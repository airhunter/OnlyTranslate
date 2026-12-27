import { describe, expect, it } from 'vitest';
import { applyEbookReadingLayout, fitEbookImagePage } from '../../entrypoints/ebook/pageLayout';

function createBookDocument(bodyMarkup: string): Document {
  const ebookDocument = document.implementation.createHTMLDocument('Doom Guy');
  ebookDocument.body.innerHTML = bodyMarkup;
  return ebookDocument;
}

describe('EPUB image page layout', () => {
  it('fits the semantic cover image to the reader viewport', () => {
    const ebookDocument = createBookDocument(`
      <section epub:type="cover">
        <figure class="img90" id="cover-image">
          <img alt="Doom Guy: Life in First Person" src="../images/9781647005368.jpg"
            style="height: 90vh; max-height: 8px !important">
          <figcaption></figcaption>
        </figure>
      </section>
    `);
    ebookDocument.body.setAttribute('epub:type', 'cover');

    expect(fitEbookImagePage(ebookDocument, { width: 1200, height: 900 })).toBe(true);

    const image = ebookDocument.querySelector('img') as HTMLImageElement;
    expect(ebookDocument.documentElement.dataset.onlytranslateEbookImagePage).toBe('true');
    expect(ebookDocument.body.style.minHeight).toBe('900px');
    expect(image.style.width).toBe('100%');
    expect(image.style.height).toBe('852px');
    expect(image.style.maxWidth).toBe('1152px');
    expect(image.style.maxHeight).toBe('852px');
    expect(image.style.getPropertyPriority('max-height')).toBe('important');
    expect(image.style.objectFit).toBe('contain');
  });

  it('fits a single-image title page with page-break markers', () => {
    const ebookDocument = createBookDocument(`
      <section epub:type="titlepage">
        <figure class="img90" id="ch00_fm02_title">
          <span epub:type="pagebreak" id="page_i"></span>
          <span epub:type="pagebreak" id="page_ii"></span>
          <img alt="Images" src="../images/title-image.jpg">
          <figcaption></figcaption>
        </figure>
      </section>
    `);
    ebookDocument.body.setAttribute('epub:type', 'frontmatter');

    expect(fitEbookImagePage(ebookDocument, { width: 1024, height: 768 })).toBe(true);
    expect((ebookDocument.querySelector('img') as HTMLImageElement).style.height).toBe('720px');
  });

  it('does not resize ordinary chapter illustrations', () => {
    const ebookDocument = createBookDocument(`
      <section epub:type="chapter">
        <p>Chapter text</p>
        <figure><img alt="Diagram" src="../images/diagram.jpg"></figure>
      </section>
    `);
    const image = ebookDocument.querySelector('img') as HTMLImageElement;

    expect(fitEbookImagePage(ebookDocument, { width: 1200, height: 900 })).toBe(false);
    expect(image.getAttribute('style')).toBeNull();
  });
});

describe('EPUB reading layout', () => {
  const styleText = (ebookDocument: Document) => (
    ebookDocument.getElementById('onlytranslate-ebook-reading-layout')?.textContent ?? ''
  );

  it('leaves the book untouched by default and after a reset', () => {
    const ebookDocument = createBookDocument('<p>Text</p>');
    applyEbookReadingLayout(ebookDocument, { paragraphGap: null, pageWidth: null });
    expect(styleText(ebookDocument)).toBe('');

    applyEbookReadingLayout(ebookDocument, { paragraphGap: 0, pageWidth: 700 });
    applyEbookReadingLayout(ebookDocument, { paragraphGap: 20, pageWidth: 700 });
    expect(ebookDocument.querySelectorAll('style')).toHaveLength(1);
    expect(styleText(ebookDocument)).toContain('max-width: 700px !important');
    expect(styleText(ebookDocument)).toContain('margin-block: 0 20px !important');

    applyEbookReadingLayout(ebookDocument, { paragraphGap: null, pageWidth: null });
    expect(ebookDocument.querySelector('style')).toBeNull();
  });

  it('changes only the adjusted option', () => {
    const ebookDocument = createBookDocument('<p>Text</p>');
    applyEbookReadingLayout(ebookDocument, { paragraphGap: 10, pageWidth: null });
    expect(styleText(ebookDocument)).not.toContain('max-width');
    applyEbookReadingLayout(ebookDocument, { paragraphGap: null, pageWidth: 700 });
    expect(styleText(ebookDocument)).not.toContain('margin-block');
  });

  it('does not limit the width of vertical books', () => {
    const ebookDocument = createBookDocument('<p>縦書き</p>');
    Object.defineProperty(ebookDocument, 'defaultView', {
      configurable: true,
      value: { getComputedStyle: () => ({ writingMode: 'vertical-rl' }) },
    });
    applyEbookReadingLayout(ebookDocument, { paragraphGap: 10, pageWidth: 700 });
    expect(styleText(ebookDocument)).not.toContain('max-width');
    expect(styleText(ebookDocument)).toContain('margin-block: 0 10px');
  });
});
