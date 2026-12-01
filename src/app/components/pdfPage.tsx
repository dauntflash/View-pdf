import type { PDFDocumentProxy, RenderTask, TextLayer } from 'pdfjs-dist'
import { useEffect, useRef, useState } from 'react'

let searchHighlight: Highlight | undefined
let activeHighlight: Highlight | undefined

function getHighlights() {
  if (!searchHighlight || !activeHighlight) {
    searchHighlight = new Highlight()
    activeHighlight = new Highlight()
    CSS.highlights.set('search', searchHighlight)
    CSS.highlights.set('search-active', activeHighlight)
  }
  return { search: searchHighlight, active: activeHighlight }
}

function findScrollParent(el: HTMLElement) {
  let parent = el.parentElement
  while (parent) {
    const { overflowY } = getComputedStyle(parent)
    if (overflowY === 'auto' || overflowY === 'scroll') return parent
    parent = parent.parentElement
  }
  return null
}

export default function PdfPage({ pdf, pageNumber, scale, withText, searchText = '', activeIndex = -1 }: {
  pdf: PDFDocumentProxy
  pageNumber: number
  scale: number
  withText: boolean
  searchText?: string
  activeIndex?: number
}) {
  const wrapperRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const textLayerRef = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState<{ w: number; h: number } | null>(null)
  const [isNear, setIsNear] = useState(false)
  const [textReady, setTextReady] = useState(false)

  useEffect(() => {
    let cancelled = false
    pdf
      .getPage(pageNumber)
      .then((page) => {
        if (cancelled) return
        const viewport = page.getViewport({ scale })
        setSize({ w: Math.floor(viewport.width), h: Math.floor(viewport.height) })
      })
      .catch(() => {})
    return () => { cancelled = true }
  }, [pdf, pageNumber, scale])

  useEffect(() => {
    const el = wrapperRef.current
    if (!el) return
    const observer = new IntersectionObserver(
      ([entry]) => setIsNear(entry.isIntersecting),
      { root: findScrollParent(el), rootMargin: '1000px 0px' }
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (!isNear) {
      const canvas = canvasRef.current
      if (canvas) {
        canvas.width = 0
        canvas.height = 0
      }
      return
    }

    let cancelled = false
    let task: RenderTask | undefined
    let tempCanvas: HTMLCanvasElement | undefined

    const draw = async () => {
      try {
        const page = await pdf.getPage(pageNumber)
        if (cancelled) return

        const viewport = page.getViewport({ scale })
        const ratio = Math.ceil(Math.max(window.devicePixelRatio || 1, 2))
        const cssWidth = Math.floor(viewport.width)
        const cssHeight = Math.floor(viewport.height)

        tempCanvas = document.createElement('canvas')
        tempCanvas.width = cssWidth * ratio
        tempCanvas.height = cssHeight * ratio

        const context = tempCanvas.getContext('2d')
        if (!context) return

        task = page.render({
          canvas: tempCanvas,
          canvasContext: context,
          viewport,
          transform: [
            tempCanvas.width / viewport.width, 0,
            0, tempCanvas.height / viewport.height,
            0, 0,
          ],
        })
        await task.promise
        if (cancelled) return

        const canvas = canvasRef.current
        const visibleContext = canvas?.getContext('2d')
        if (!canvas || !visibleContext) return

        canvas.width = tempCanvas.width
        canvas.height = tempCanvas.height
        visibleContext.drawImage(tempCanvas, 0, 0)
      } catch (error) {
        if (!cancelled) console.error('PDF rendering failed:', error)
      } finally {
        if (tempCanvas) {
          tempCanvas.width = 0
          tempCanvas.height = 0
        }
      }
    }

    draw()

    return () => {
      cancelled = true
      task?.cancel()
    }
  }, [pdf, pageNumber, scale, isNear])

  useEffect(() => {
    setTextReady(false)
    const textLayerDiv = textLayerRef.current
    if (!textLayerDiv) return

    if (!isNear || !withText) {
      textLayerDiv.replaceChildren()
      return
    }

    let cancelled = false
    let layer: TextLayer | undefined

    const renderTextLayer = async () => {
      try {
        const { TextLayer } = await import('pdfjs-dist')
        const page = await pdf.getPage(pageNumber)
        if (cancelled) return

        const viewport = page.getViewport({ scale })
        textLayerDiv.replaceChildren()

        layer = new TextLayer({
          textContentSource: page.streamTextContent(),
          container: textLayerDiv,
          viewport,
        })
        await layer.render()
        if (!cancelled) setTextReady(true)
      } catch (error) {
        if (!cancelled) console.error('Text layer failed:', error)
      }
    }

    void renderTextLayer()

    return () => {
      cancelled = true
      layer?.cancel()
    }
  }, [pdf, pageNumber, scale, isNear, withText])

  useEffect(() => {
    if (typeof Highlight === 'undefined' || !CSS.highlights) return

    const textLayerDiv = textLayerRef.current
    const query = searchText.toLowerCase()
    if (!textLayerDiv || !textReady || !query) return

    const walker = document.createTreeWalker(textLayerDiv, NodeFilter.SHOW_TEXT)
    const pieces: { node: Text; start: number }[] = []
    let fullText = ''

    while (walker.nextNode()) {
      const node = walker.currentNode as Text
      pieces.push({ node, start: fullText.length })
      fullText += node.textContent ?? ''
    }
    fullText = fullText.toLowerCase()

    const locate = (pos: number) => {
      for (let i = pieces.length - 1; i >= 0; i--) {
        if (pos >= pieces[i].start) {
          return { node: pieces[i].node, offset: pos - pieces[i].start }
        }
      }
      return null
    }

    const ranges: Range[] = []
    let from = 0

    while (true) {
      const pos = fullText.indexOf(query, from)
      if (pos === -1) break

      const start = locate(pos)
      const end = locate(pos + query.length - 1)

      if (start && end) {
        const range = new Range()
        range.setStart(start.node, start.offset)
        range.setEnd(end.node, end.offset + 1)
        ranges.push(range)
      }
      from = pos + query.length
    }

    const { search, active } = getHighlights()
    ranges.forEach((range, i) => (i === activeIndex ? active : search).add(range))

    if (activeIndex >= 0 && ranges[activeIndex]) {
      ranges[activeIndex].startContainer.parentElement?.scrollIntoView({ block: 'center' })
    }

    return () => {
      ranges.forEach((range) => {
        search.delete(range)
        active.delete(range)
      })
    }
  }, [searchText, textReady, activeIndex])

  return (
    <div
      ref={wrapperRef}
      className="relative isolate bg-white shadow-[5px_2px_20px_rgba(0,0,0,0.2)]"
      style={{
        width: size?.w ?? Math.floor(595 * scale),
        height: size?.h ?? Math.floor(842 * scale),
        '--total-scale-factor': scale,
      } as React.CSSProperties}
    >
      <canvas ref={canvasRef} className="block w-full" />
      <div ref={textLayerRef} className="textLayer absolute inset-0"></div>
    </div>
  )
}