import { ChakraProvider } from '@chakra-ui/react';
import theme from '../lib/theme';
import { EditionProvider } from '../lib/edition';
import Head from 'next/head';
import '../styles/globals.css';
import { useEffect } from 'react';
import { useRouter } from 'next/router';

function MyApp({ Component, pageProps }) {
  const router = useRouter();
  
  useEffect(() => {
    // 處理 GitHub Pages 上的 SPA 路由
    // 檢查 URL 是否包含重定向信息
    const redirect = sessionStorage.redirect;
    delete sessionStorage.redirect;
    
    // 如果存在重定向路徑，則導航到該路徑
    if (redirect && redirect !== location.href) {
      router.replace(redirect);
    }
  }, []);

  return (
    <ChakraProvider theme={theme}>
      <Head>
        <title>Formosa Oversee - 台資企業海外永續資訊揭露平台</title>
        <meta name="description" content="追蹤台灣上市公司在海外工廠的環境違規與污染事件：各國政府裁罰、美國 EPA、法院、公司文件與媒體報導，逐筆查證並歸屬到台灣母公司" />
        <link rel="icon" type="image/svg+xml" href="/brand-mark.svg" />
        <script dangerouslySetInnerHTML={{
          __html: `
            // 檢查是否是從 404 頁面重定向過來的
            (function() {
              var redirect = window.location.search.match(/\\?\\/(.*)/);
              if (redirect && redirect.length > 1) {
                var path = redirect[1];
                history.replaceState(null, null, '/' + path);
                sessionStorage.redirect = '/' + path;
              }
            })();
          `
        }} />
      </Head>
      <EditionProvider><Component {...pageProps} /></EditionProvider>
    </ChakraProvider>
  );
}

export default MyApp; 