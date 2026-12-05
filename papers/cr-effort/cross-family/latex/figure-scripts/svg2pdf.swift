import AppKit

let args = CommandLine.arguments
guard args.count == 3, let image = NSImage(contentsOfFile: args[1]) else {
    FileHandle.standardError.write("usage: svg2pdf <in.svg> <out.pdf> (or the SVG could not be loaded)\n".data(using: .utf8)!)
    exit(2)
}
var box = CGRect(origin: .zero, size: image.size)
guard let consumer = CGDataConsumer(url: URL(fileURLWithPath: args[2]) as CFURL),
      let pdf = CGContext(consumer: consumer, mediaBox: &box, nil) else { exit(1) }
pdf.beginPDFPage(nil)
NSGraphicsContext.saveGraphicsState()
NSGraphicsContext.current = NSGraphicsContext(cgContext: pdf, flipped: false)
image.draw(in: box)
NSGraphicsContext.restoreGraphicsState()
pdf.endPDFPage()
pdf.closePDF()
