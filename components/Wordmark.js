import Link from 'next/link';
import styles from '../styles/Wordmark.module.css';

export default function Wordmark() {
  return <Link href="/" className={styles.wordmark} aria-label="Formosa Oversee 首頁">
    <span className={styles.mark} aria-hidden="true" />
    <span lang="en">Formosa <i>Oversee</i></span>
  </Link>;
}
