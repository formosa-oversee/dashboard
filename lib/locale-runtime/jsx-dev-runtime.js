import { jsxDEV as baseJsxDEV, Fragment } from 'react/jsx-dev-runtime';
import { localizedProps } from '../language';
export { Fragment };
export const jsxDEV=(type,props,...rest)=>baseJsxDEV(type,localizedProps(type,props),...rest);
