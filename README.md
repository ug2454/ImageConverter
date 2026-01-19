# ImageConverter

Local-only HEIC/HEIF to PNG/JPG/WEBP converter that runs entirely in the browser.

## Features

- Drag-and-drop HEIC/HEIF input with instant previews
- Converts to PNG (lossless), JPG, or WEBP
- Uses `heic2any` with a canvas fallback when supported by the browser
- No uploads or server required

## Usage

1. Open `index.html` in a modern browser.
2. Drop HEIC/HEIF files or use the file picker.
3. Choose the output format and click Convert.

## Notes

- Some HEIC variants may not be supported by `heic2any`. If the browser can decode the image natively, the canvas fallback will attempt the conversion.
