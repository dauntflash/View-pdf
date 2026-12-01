'use client'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { useState, useEffect, useRef } from "react";
import type { KeyboardEvent } from "react";

import PdfPage from "./pdfPage";

type PageText = { pageNumber: number; content: string }
type Match = { pageNumber: number; indexOnPage: number }

export default function PdfRender() {
    const [file, setFile] = useState<PDFDocumentProxy | null>(null)
    const [fileName, setFileName] = useState<string | null>(null)
    const [error, setError] = useState<string | null>(null)
    const [scale, setScale] = useState<number>(1)
    const [showDropDown, setShowDropDown] = useState<boolean>(false)
    const [currentPage, setCurrentPage] = useState(1)
    const mainRef = useRef<HTMLDivElement>(null)
    const [inputPage, setInputPage] = useState<string>('')
    const [toggleSearchBar, setToggleSearchBar] = useState<boolean>(false)
    const [searchText, setSearchText] = useState<string>('')
    const [pagesContent, setPagesContent] = useState<PageText[]>([])
    const [matches, setMatches] = useState<Match[]>([])
    const [activeMatch, setActiveMatch] = useState(0)
    const active = matches[activeMatch]
    const iframeRef = useRef<HTMLIFrameElement | null>(null)
    const [fileUrl, setFileUrl] = useState<string | null>(null)
    const [printReady, setPrintReady] = useState(false)
    const loadIdRef = useRef(0)

    const formatFileSize: (fileSize: number) => string = (fileSize) => {
        if (fileSize < 1024) return `${fileSize} B`;
        if (fileSize < 1024 ** 2) return `${(fileSize / 1024).toFixed(2)} KB`;
        if (fileSize < 1024 ** 3) return `${(fileSize / 1024 ** 2).toFixed(2)} MB`;
        return `${(fileSize / 1024 ** 3).toFixed(2)} GB`;
    }

    useEffect(() => {
        return () => {
            file?.cleanup()
        }
    }, [file])

    useEffect(() => {
        return () => {
            if (fileUrl) URL.revokeObjectURL(fileUrl)
        }
    }, [fileUrl])

    const handleFile = async (selected: File | undefined | null) => {
        if (!selected) return
        if (selected.type !== 'application/pdf') {
            setError("The file isnt a pdf. Choose a file ending with .pdf")
            setTimeout(() => setError(null), 3000)
            return
        }
        setError(null)

        const loadId = ++loadIdRef.current
        const url = URL.createObjectURL(selected)
        let adopted = false

        try {
            const pdfjs = await import('pdfjs-dist')
            pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs'

            const pdf = await pdfjs.getDocument({ url }).promise
            if (loadId !== loadIdRef.current) {
                pdf.cleanup()
                URL.revokeObjectURL(url)
                return
            }

            adopted = true
            setFile(pdf)
            setFileUrl(url)
            setPrintReady(false)
            setFileName(selected.name)
            setPagesContent([])
            setMatches([])
            setActiveMatch(0)
            setCurrentPage(1)

            const allPages: PageText[] = []
            for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
                const page = await pdf.getPage(pageNum)
                const textContent = await page.getTextContent()
                if (loadId !== loadIdRef.current) return
                const text = textContent.items
                    .map((item) => ('str' in item ? item.str : ''))
                    .join('')
                allPages.push({ pageNumber: pageNum, content: text })
                page.cleanup()
            }
            if (loadId !== loadIdRef.current) return
            setPagesContent(allPages)
        } catch (error) {
            if (!adopted) URL.revokeObjectURL(url)
            if (loadId !== loadIdRef.current) return
            setError("Error loading the PDF file. Please try again.")
            setTimeout(() => setError(null), 3000)
        }
    }

    const handleScroll = (pageNumber: number) => {
        const pageElement = document.getElementById(`pdf-page-${pageNumber}`);
        if (pageElement) {
            pageElement.scrollIntoView({ block: 'start' });
        }
    }

    useEffect(() => {
        if (!file || !mainRef.current) return

        const observer = new IntersectionObserver(
            (entries) => {
                entries.forEach((entry) => {
                    if (entry.isIntersecting) {
                        setCurrentPage(Number(entry.target.id.replace('pdf-page-', '')))
                    }
                })
            },
            { root: mainRef.current, rootMargin: '-10% 0px -85% 0px' }
        )

        for (let i = 1; i <= file.numPages; i++) {
            const el = document.getElementById(`pdf-page-${i}`)
            if (el) observer.observe(el)
        }

        return () => observer.disconnect()
    }, [file])

    useEffect(() => {
        document
            .getElementById(`thumb-${currentPage}`)
            ?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    }, [currentPage])

    const applyPageInput = () => {
        const value = Number(inputPage)

        if (!file || !inputPage || Number.isNaN(value)) {
            setInputPage(String(currentPage))
            return
        }

        const page = Math.max(1, Math.min(file.numPages, value))
        setInputPage(String(page))

        if (page !== currentPage) {
            setCurrentPage(page)
            handleScroll(page)
        }
    }

    const handleInputKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'Enter') applyPageInput()
    }

    useEffect(() => {
        setInputPage(String(currentPage))
    }, [currentPage])

    const handleSearch = () => {
        const query = searchText.toLowerCase().trim()
        if (!query) {
            setMatches([])
            return
        }

        const found: Match[] = []

        pagesContent.forEach((page) => {
            const text = page.content.toLowerCase()
            let from = 0
            let indexOnPage = 0

            while (true) {
                const pos = text.indexOf(query, from)
                if (pos === -1) break
                found.push({ pageNumber: page.pageNumber, indexOnPage })
                indexOnPage++
                from = pos + query.length
            }
        })

        setMatches(found)
    }

    useEffect(() => {
        handleSearch()
        setActiveMatch(0)
    }, [searchText, pagesContent])

    const moveSearchPage = (target: number) => {
        if (matches.length === 0) return

        const position = (target + matches.length) % matches.length

        setActiveMatch(position)
        if (matches[position].pageNumber !== currentPage) {
            handleScroll(matches[position].pageNumber)
        }
    }

    useEffect(() => {
        if (!toggleSearchBar) setSearchText('')
    }, [toggleSearchBar])

    const handlePrint = () => {
        const frameWindow = iframeRef.current?.contentWindow
        if (!frameWindow || !printReady) {
            if (fileUrl) window.open(fileUrl, '_blank')
            return
        }
        try {
            frameWindow.focus()
            frameWindow.print()
        } catch {
            if (fileUrl) window.open(fileUrl, '_blank')
        }
    }
    const resetFileUpload = () => {
        loadIdRef.current += 1
        setFile(null)
        setFileUrl(null)
        setFileName(null)
        setPagesContent([])
        setMatches([])
        setSearchText('')
        setActiveMatch(0)
        setToggleSearchBar(false)
        setCurrentPage(1)
        setPrintReady(false)
        setScale(1)
        setShowDropDown(false)
    }
    return (
        <div onDragOver={(e) => e.preventDefault()} onDrop={(e) => {
            e.preventDefault()
            handleFile(e.dataTransfer.files[0])
        }}
            className="h-full relative">
            <div className="">
                {error && (
                    <div className="p-3 bg-red-100 text-red-700 font-bold absolute top-5 rounded-md mx-auto" >
                        <span>{error}</span>
                    </div>
                )}
            </div>
            <div className='h-full' >
                {file ? (
                    <>
                        <div className="absolute bottom-5 right-10 flex flex-col gap-2 z-50">
                            {showDropDown && (
                                <div className="p-2 bg-white rounded-xl flex flex-col items-center justify-center gap-1 shadow-xl *:cursor-pointer *:text-center *:p-1 *:w-full *:rounded-md *:hover:bg-red-700/20 *:hover:text-red-700">
                                    {[0.5, 1, 1.5, 2, 2.5, 3].map((value) => (
                                        <span key={value} onClick={() => {
                                            setScale(value)
                                            setShowDropDown(false)
                                        }}
                                            className={value === scale ? 'bg-red-700/20 text-red-700' : ''}>{value * 100}%</span>
                                    ))}
                                </div>
                            )}
                            <div className=" px-4 py-2 text-red-700 rounded-xl flex items-center justify-between gap-3 shadow-[5px_2px_20px_rgba(0,0,0,0.2)] font-bold *:cursor-pointer bg-white w-42.5">
                                <span className='bi bi-dash' onClick={() => setScale((prev) => Math.max(prev - 0.25, 0.5))}></span>
                                <div className='mx-2 flex gap-1 flex-1 cursor-pointer justify-between items-center' onClick={() => setShowDropDown((prev) => !prev)}>
                                    <span>{scale * 100}% </span><span className='bi bi-chevron-down text-sm text-bold '></span>
                                </div>
                                <span className='bi bi-plus' onClick={() => setScale((prev) => Math.min(prev + 0.25, 3))}></span>
                            </div>
                        </div>
                        {file.numPages > 0 && (
                            <div className="flex flex-col h-full min-h-0 overflow-hidden">
                                <div className="flex py-1 px-12 w-full justify-between items-center bg-white border border-blue-200/50 font-light text-gray-600">
                                    <div className="flex gap-3 py-2 items-center ">
                                        <span className="font-bold text-gray-600">{fileName}</span>
                                        <span className='bi bi-x text-red-700 text-2xl cursor-pointer' title='close file' onClick={resetFileUpload}></span>
                                    </div>
                                    <div className="flex items-center gap-10">
                                        <span className='italic text-sm flex items-center gap-1'>Page: <span className=' border-2 w-10 border-blue-400/60'>
                                            <input
                                                type="text"
                                                inputMode="numeric"
                                                value={inputPage}
                                                onChange={(e) => setInputPage(e.target.value.replace(/\D/g, ''))}
                                                onKeyDown={handleInputKeyDown}
                                                onBlur={applyPageInput}
                                                className="w-10 border-none outline-none p-1"
                                            />
                                        </span> of {file.numPages}</span>
                                        <div className="flex gap-1 cursor-pointer border-l-2 border-blue-200" onClick={() => (setToggleSearchBar((prev) => !prev))}>
                                            <span className='bi bi-search px-2 text-blue-400/60'></span>
                                            <span >search</span>
                                        </div>
                                        <div className="flex gap-1 cursor-pointer border-l-2 border-blue-200" onClick={handlePrint}>
                                            <span className='bi bi-printer px-2 text-blue-400/60'></span>
                                            <span>print</span>
                                        </div>
                                    </div>
                                </div>
                                <div className="h-full overflow-hidden min-h-0 flex">
                                    <div className="h-full min-h-0 overflow-hidden flex flex-col w-70 border-blue-200/50 border-r-2 bg-white">
                                        <div className="overflow-y-auto py-3">
                                            <div className="flex flex-col items-center justify-center gap-4 my-3 py-4 *:cursor-pointer">
                                                {Array.from({ length: file.numPages }, (_, index) => (
                                                    <div key={index + 1} id={`thumb-${index + 1}`} onClick={() => handleScroll(index + 1)} className={`border rounded-md p-3 flex flex-col items-center justify-center gap-1 hover:border-blue-400 border-blue-200/20 ${currentPage === index + 1 ? 'bg-blue-200/30' : ''}`}>
                                                        <PdfPage pdf={file} pageNumber={index + 1} scale={0.25} withText={false} searchText='' />
                                                        <span className="font-light  text-[13px]">{index + 1}</span>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    </div>
                                    <div className="overflow-auto flex-1 flex w-full flex-col">
                                        {toggleSearchBar && <div className="bg-white h-12 w-full flex items-center px-4 py-4 gap-4">
                                            <div className=" rounded-xl border border-blue-400/50 outline-blue-400/60 w-[40%] flex justify-between items-center p-1">
                                                <input type="text" autoFocus placeholder='Search' value={searchText} className=' p-1 w-[90%] outline-none border-none '
                                                    onChange={(e) =>
                                                        setSearchText(e.target.value)
                                                    }
                                                    onKeyDown={(e) => {
                                                        if (e.key === 'Enter') {
                                                            moveSearchPage(activeMatch + 1)
                                                        }
                                                    }}
                                                />
                                                <span className='text-gray-600 font-light text-sm'>{matches.length > 0 ? activeMatch + 1 : 0}/{matches.length}</span>
                                            </div>
                                            <span className='bi bi-chevron-down cursor-pointer' onClick={() => moveSearchPage(activeMatch + 1)}></span>
                                            <span className='bi bi-chevron-up cursor-pointer' onClick={() => moveSearchPage(activeMatch - 1)}></span>
                                            <span className="bi bi-x cursor-pointer text-2xl" onClick={() => setToggleSearchBar(false)} ></span>
                                        </div>}
                                        <div ref={mainRef} className="overflow-auto flex-1 flex w-full">
                                            <div className="flex flex-col gap-4 py-7 mx-auto ">
                                                {Array.from({ length: file.numPages }, (_, index) => (
                                                    <div key={index + 1} id={`pdf-page-${index + 1}`} className="scroll-mt-16">
                                                        <PdfPage pdf={file} pageNumber={index + 1} scale={scale} withText={true} searchText={searchText.trim()} activeIndex={active?.pageNumber === index + 1 ? active.indexOnPage : -1} />
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                                {fileUrl && (
                                    <iframe
                                        key={fileUrl}
                                        ref={iframeRef}
                                        src={fileUrl}
                                        title="Print Document"
                                        onLoad={() => setPrintReady(true)}
                                        style={{
                                            position: "fixed",
                                            right: 0,
                                            bottom: 0,
                                            width: 0,
                                            height: 0,
                                            border: 0,
                                        }}
                                    />
                                )}
                            </div>
                        )}
                    </>
                ) : (
                    <div className="h-[60vh] mx-auto flex flex-col justify-center text-center items-center">
                        <span className="font-bold text-xl">Drag a PDF here to start editing</span>
                        <span className="font-light text-sm">Or choose a file from your device. <br /> Your fle stays in the browser and isn't uploaded anywhere</span>
                        <div className="m-2 p-7">
                            <label htmlFor="fileInput" className="p-3 rounded-md bg-red-700 text-white text-center cursor-pointer w-max">Upload File</label>
                            <input id="fileInput" hidden type="file" accept=".pdf" className="w-full" onChange={(e) => handleFile(e.target.files?.[0])} />
                        </div>
                    </div>
                )}
            </div>
        </div>
    )
}