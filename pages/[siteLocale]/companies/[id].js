import { localizedPaths } from '../../../lib/locale-static';
import { getStaticPaths as originalPaths } from '../../companies/[id]';
export { default, getStaticProps } from '../../companies/[id]';
export const getStaticPaths = localizedPaths(originalPaths);
