import { localizedPaths } from '../../lib/locale-static';
export { default, getStaticProps } from '../versions';
export const getStaticPaths = localizedPaths();
