import Document, { Html, Head, Main, NextScript } from 'next/document';
import { defaultLanguage, isLanguage } from '../lib/locale-path';
import { languageState } from '../lib/language';
import { dictionary, inLanguage } from '../lib/server-language';

export default class SiteDocument extends Document {
  static async getInitialProps(ctx) {
    const language = ctx.query.siteLocale;
    if (!isLanguage(language) || language === defaultLanguage) {
      return { ...await Document.getInitialProps(ctx), language: defaultLanguage };
    }
    const { messages, src } = dictionary(language);
    const props = await inLanguage(languageState(language, messages), () => Document.getInitialProps(ctx));
    return { ...props, language, dictionarySrc: src };
  }

  render() {
    const { language, dictionarySrc } = this.props;
    return <Html lang={language}>
      <Head>{dictionarySrc && <script src={dictionarySrc} defer />}</Head>
      <body>
        <Main />
        <NextScript />
      </body>
    </Html>;
  }
}
