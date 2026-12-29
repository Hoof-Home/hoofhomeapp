// A photo as a phone takes them: 12 megapixels and about 5 MB, far bigger than the app should ever keep. It's speckled all
// over, because a plain one would come out small. Made when it's needed rather than saved with the code.
let made;

module.exports = async function phonePhoto(browser) {
  made ??= (async () => {
    const context = await browser.newContext();
    const page = await context.newPage();
    const jpeg = await page.evaluate(() => {
      const canvas = document.createElement('canvas');
      [canvas.width, canvas.height] = [4032, 3024];
      const pen = canvas.getContext('2d');
      const paint = pen.createLinearGradient(0, 0, 4032, 3024);
      paint.addColorStop(0, '#7a4a34');
      paint.addColorStop(1, '#1b3526');
      pen.fillStyle = paint;
      pen.fillRect(0, 0, 4032, 3024);
      const dots = pen.getImageData(0, 0, 4032, 3024);
      for (let i = 0; i < dots.data.length; i += 4) {
        const speckle = (Math.random() - 0.5) * 60;
        for (let c = 0; c < 3; c++) dots.data[i + c] += speckle;
      }
      pen.putImageData(dots, 0, 0);
      return canvas.toDataURL('image/jpeg', 0.9).split(',')[1];
    });
    await page.close();
    await context.close();
    return { name: 'phone.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(jpeg, 'base64') };
  })();
  return made;
};
