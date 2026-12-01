# View PDF

A PDF viewer and editor that runs entirely in your browser, built with Next.js, React, and TypeScript. Open a PDF, read it, search it, and print it. Your file is never uploaded anywhere.

## Features

- Drag and drop a PDF, or choose one from your device
- Clear error message if the file isn't a PDF
- Zoom from 50% to 300% with the buttons or the dropdown
- Sharp rendering on high-resolution screens
- Stays fast on long documents: only pages near the screen are drawn
- Thumbnail sidebar that follows your scrolling, and jumps to a page when you click it
- Type a page number to jump straight to it
- Selectable, copyable text
- Search with a match counter, next and previous buttons, and highlighted results (the current match has its own color)
- Print the open document
- Replace or close the open file

## Tech stack

- [Next.js](https://nextjs.org/) and [React](https://react.dev/)
- [TypeScript](https://www.typescriptlang.org/)
- [Tailwind CSS](https://tailwindcss.com/)
- [PDF.js](https://mozilla.github.io/pdf.js/) (`pdfjs-dist`) for reading and drawing PDFs
- [Bootstrap Icons](https://icons.getbootstrap.com/)

## Getting started

You need a recent version of Node.js.

```bash
git clone https://github.com/dauntflash/pdf-editor.git
cd pdf-editor
npm install
```

The app loads the PDF.js worker from `public/pdf.worker.min.mjs`. If that file isn't in your `public` folder, copy it from `node_modules/pdfjs-dist/build/pdf.worker.min.mjs`. If you update `pdfjs-dist`, copy the worker again so the two versions match.

Start the development server:

```bash
npm run dev
```

Then open [http://localhost:3000](http://localhost:3000).

To build for production:

```bash
npm run build
npm start
```

## How it works

- PDF.js reads the file and draws each page onto a canvas. A transparent text layer sits on top, which is what makes the text selectable.
- Pages are only drawn when they are close to the visible area, and are cleared again when they scroll far away. This keeps memory use down on long files.
- When a file opens, the text of every page is read once in the background. Searches run on that text, and matches are highlighted with the browser's CSS Custom Highlight API.
- Printing uses the browser's own print dialog on the original file.

## Project structure

```
app/
  page.tsx                  Page layout and header
  components/
    pdfRender.tsx           File upload, toolbar, sidebar, search, zoom, print
    pdfPage.tsx             Draws a single page and its text layer
public/
  pdf.worker.min.mjs        PDF.js worker
```

## Browser support

Search highlighting needs the CSS Custom Highlight API, which is available in recent versions of Chrome, Edge, Safari, and Firefox. In older browsers the viewer still works, but matches won't be highlighted.

## Known limitations

- Scanned PDFs that are only images have no text, so text selection and search won't find anything.
- Very large PDFs at high zoom use a lot of memory.
- Printing prints the original file, not any edits.

## Roadmap

- Editing tools built with `pdf-lib`, such as adding blank pages
- Saving the edited PDF
