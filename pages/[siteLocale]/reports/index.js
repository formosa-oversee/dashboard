import { localizedPaths } from '../../../lib/locale-static';
export { default } from '../../reports/index';
export function getStaticProps() { return { props: {} }; }
export const getStaticPaths = localizedPaths();
