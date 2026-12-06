// ImageIO dekodira piksele pre nego što servis prihvati fotografiju.
import Foundation
import CoreGraphics
import ImageIO

let bytes = FileHandle.standardInput.readDataToEndOfFile()
guard bytes.count > 0, bytes.count <= 2 * 1024 * 1024,
      let source = CGImageSourceCreateWithData(bytes as CFData, nil),
      CGImageSourceGetCount(source) == 1,
      CGImageSourceGetStatus(source) == .statusComplete,
      let type = CGImageSourceGetType(source) as String?,
      type == (CommandLine.arguments.last == "image/png" ? "public.png" : "public.jpeg"),
      let metadata = CGImageSourceCopyPropertiesAtIndex(source, 0, nil) as? [CFString: Any],
      let width = metadata[kCGImagePropertyPixelWidth] as? Int,
      let height = metadata[kCGImagePropertyPixelHeight] as? Int,
      width > 0, height > 0, width <= 16384, height <= 16384,
      width * height <= 16_000_000 else { exit(1) }

let options = [kCGImageSourceShouldCache: true, kCGImageSourceShouldCacheImmediately: true] as CFDictionary
guard let image = CGImageSourceCreateImageAtIndex(source, 0, options),
      CGImageSourceGetStatusAtIndex(source, 0) == .statusComplete,
      let pixels = image.dataProvider?.data, CFDataGetLength(pixels) > 0 else { exit(1) }
