import { FiChevronDown } from 'react-icons/fi';
import controls from '../styles/Controls.module.css';

export default function FilterSelect({ children, fullWidth = false, ...props }) {
  return <span className={fullWidth ? controls.fullSelect : controls.selectBox}>
    <select {...props} className={controls.select}>{children}</select>
    <FiChevronDown className={controls.chevron} aria-hidden="true" />
  </span>;
}
