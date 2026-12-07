import { localizedPaths } from '../../../lib/locale-static';
import { getStaticPaths as originalPaths } from '../../places/[country]';
export { default, getStaticProps } from '../../places/[country]';
export const getStaticPaths = localizedPaths(originalPaths);
