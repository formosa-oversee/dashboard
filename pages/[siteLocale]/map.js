import { localizedPaths } from '../../lib/locale-static';
export { default, getStaticProps } from '../map';
export const getStaticPaths = localizedPaths();
