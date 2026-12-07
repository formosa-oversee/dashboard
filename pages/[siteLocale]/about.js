import { localizedPaths } from '../../lib/locale-static';
export { default, getStaticProps } from '../about';
export const getStaticPaths = localizedPaths();
