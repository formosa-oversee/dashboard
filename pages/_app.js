import { ChakraProvider } from '@chakra-ui/react';
import theme from '../lib/theme';
import Head from 'next/head';
import '../styles/globals.css';
import { useEffect, useState, useRef } from 'react';
import { useRouter } from 'next/router';
import { activateLanguage, isLanguage, loadLanguage } from '../lib/language';
import { LanguageContext } from '../components/LanguageMenu';

const languageError = {
  'zh-Hant': ['無法載入語言檔。', '重試'],
  ja: ['言語ファイルを読み込めませんでした。', '再試行'],
  en: ['The language file could not be loaded.', 'Try again'],
  id: ['Berkas bahasa gagal dimuat.', 'Coba lagi'],
  vi: ['Không tải được tệp ngôn ngữ.', 'Thử lại'],
  th: ['โหลดไฟล์ภาษาไม่ได้', 'ลองอีกครั้ง'],
};

function MyApp({ Component, pageProps }) {
  const router = useRouter();
  const [code,setCode] = useState('zh-Hant');
  const [failure,setFailure] = useState(null);
  const request = useRef(0);
  async function apply(code) {
    const id=++request.current;
    try {
      const dict=await loadLanguage(code);
      if(id!==request.current) return;
      activateLanguage(code,dict);
      document.documentElement.lang=code;
      try {localStorage.setItem('formosa-language',code);} catch {}
      setCode(code);setFailure(null);
    } catch {if(id===request.current) setFailure(code);}
  }
  useEffect(()=>{
    if(!router.isReady) return;
    let saved;
    try {saved=localStorage.getItem('formosa-language');} catch {}
    const next=router.query.lang || saved;
    apply(isLanguage(next) ? next : 'zh-Hant');
  },[router.isReady,router.query.lang]);
  function choose(next) {
    const url=new URL(location.href);
    url.searchParams.set('lang',next);
    router.replace(url.pathname+url.search+url.hash,undefined,{shallow:true,scroll:false});
    if(router.query.lang===next) apply(next);
  }
  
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
      <LanguageContext.Provider value={{code,choose}}>
        {failure && <div role="alert" lang={failure} translate="no">
          {languageError[failure][0]} <button translate="no" onClick={()=>apply(failure)}>{languageError[failure][1]}</button>
        </div>}
        <Component key={code} {...pageProps} />
      </LanguageContext.Provider>
    </ChakraProvider>
  );
}

export default MyApp;
