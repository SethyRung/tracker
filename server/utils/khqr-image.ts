export function getKhqrImageType(image: Buffer) {
  if (
    image.length >= 57 &&
    image.subarray(0, 16).equals(Buffer.from("89504e470d0a1a0a0000000d49484452", "hex")) &&
    image.readUInt32BE(16) > 0 &&
    image.readUInt32BE(20) > 0
  ) {
    let hasImageData = false;
    for (let offset = 33; offset + 12 <= image.length;) {
      const length = image.readUInt32BE(offset);
      const chunk = image.toString("ascii", offset + 4, offset + 8);
      offset += length + 12;
      if (offset > image.length) {
        break;
      }
      if (chunk === "IDAT" && length > 0) {
        hasImageData = true;
      }
      if (chunk === "IEND" && length === 0 && offset === image.length && hasImageData) {
        return "image/png";
      }
    }
  }

  if (
    image.length < 16 ||
    image.readUInt16BE(0) !== 0xff_d8 ||
    image.readUInt16BE(image.length - 2) !== 0xff_d9
  ) {
    return;
  }

  let hasFrame = false;
  for (let offset = 2; offset + 4 <= image.length - 2;) {
    if (image[offset++] !== 0xff) {
      return;
    }
    while (image[offset] === 0xff) {
      offset++;
    }
    const marker = image[offset++];
    if (marker === undefined || offset + 2 > image.length - 2) {
      return;
    }
    const length = image.readUInt16BE(offset);
    if (length < 2 || offset + length > image.length - 2) {
      return;
    }
    if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
      hasFrame =
        length >= 11 && image.readUInt16BE(offset + 3) > 0 && image.readUInt16BE(offset + 5) > 0;
    }
    if (marker === 0xda) {
      if (hasFrame && length >= 8 && offset + length < image.length - 2) {
        return "image/jpeg";
      }
      return;
    }
    offset += length;
  }
}
