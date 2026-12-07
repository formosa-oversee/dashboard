import { localizedPaths } from '../../lib/locale-static';
export { default, getStaticProps } from '../search';
export const getStaticPaths = localizedPaths();
