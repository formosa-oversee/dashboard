import { localizedPaths } from '../../../lib/locale-static';
export { default, getStaticProps } from '../../places/index';
export const getStaticPaths = localizedPaths();
