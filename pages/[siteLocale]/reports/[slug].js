import { localizedPaths } from '../../../lib/locale-static';
import { getStaticPaths as originalPaths } from '../../reports/[slug]';
export { default, getStaticProps } from '../../reports/[slug]';
export const getStaticPaths = localizedPaths(originalPaths);
