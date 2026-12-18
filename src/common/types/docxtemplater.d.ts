declare module 'docxtemplater' {
  interface DocxtemplaterOptions {
    paragraphLoop?: boolean;
    linebreaks?: boolean;
    modules?: any[];
  }

  class Docxtemplater {
    constructor(zip: any, options?: DocxtemplaterOptions);
    render(data: any): void;
    getZip(): {
      generate(options: { type: string; compression?: string }): Buffer;
    };
  }

  export default Docxtemplater;
}

declare module 'pizzip' {
  class PizZip {
    constructor(content: string | Buffer, options?: any);
  }

  export default PizZip;
}
