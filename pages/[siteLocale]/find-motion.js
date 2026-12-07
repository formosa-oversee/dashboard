import { localizedPaths } from '../../lib/locale-static';
export { default } from '../find-motion';
export function getStaticProps() { return { props: {} }; }
export const getStaticPaths = localizedPaths();
