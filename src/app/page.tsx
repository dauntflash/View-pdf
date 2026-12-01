 'use client'
import Link from "next/link";
import PdfRender from "./components/pdfRender";

export default function Home() {

  return (
    <div className="flex flex-col h-screen">
      <div className="px-12 flex items-center justify-between bg-white shadow-3xs h-[8%]">
        <div className=" flex items-center gap-1">
          <span className="font-bold text-xl">View </span>
          <span className="bg-red-700 p-2 rounded-md text-white font-extrabold">PDF</span>
        </div>
        <Link className="bi bi-github text-2xl text-red-700" href="https://github.com/dauntflash/View-pdf"/>
      </div>
      <div className="flex-1 min-h-0 overflow-hidden">
        <PdfRender />
      </div>
    </div>
  );
}
