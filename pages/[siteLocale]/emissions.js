import { localizedPaths } from '../../lib/locale-static';
export { default, getStaticProps } from '../emissions';
export const getStaticPaths = localizedPaths();
