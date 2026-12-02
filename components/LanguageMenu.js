import {createContext,useContext} from 'react';
import {FiGlobe} from 'react-icons/fi';
import {languages,languageLabel} from '../lib/language';
import styles from '../styles/Site.module.css';
export const LanguageContext=createContext({code:'zh-Hant',choose:()=>{}});
export default function LanguageMenu() {
  const {code,choose}=useContext(LanguageContext);
  return <label className={styles.language} title={languageLabel(code)}><FiGlobe aria-hidden="true"/>
    <bdi data-language-name="" lang={code} translate="no">{languages[code]}</bdi>
    <select aria-label={languageLabel(code)} value={code} onChange={e=>choose(e.target.value)}>
      {Object.entries(languages).map(([id,name])=><option key={id} lang={id} value={id}>{name}</option>)}
    </select>
  </label>;
}
