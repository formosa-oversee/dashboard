import { localizedPaths } from '../../../../../lib/locale-static';
import { getStaticPaths as originalPaths } from '../../../../companies/[id]/facilities/[facilityId]';
export { default, getStaticProps } from '../../../../companies/[id]/facilities/[facilityId]';
export const getStaticPaths = localizedPaths(originalPaths);
