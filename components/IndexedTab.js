import { chakra, useTab, useTabsContext, useTabsStyles } from '@chakra-ui/react';

// Chakra discovers button positions after mounting. These fixed-order tabs need
// their panel associations in the exported HTML as well as after hydration.
export default function IndexedTab({ index, children }) {
  const props = useTab({});
  const { id, selectedIndex } = useTabsContext();
  const styles = useTabsStyles();
  return <chakra.button {...props} className="chakra-tabs__tab"
    id={id + '--tab-' + index} aria-controls={id + '--tabpanel-' + index}
    aria-selected={index === selectedIndex} tabIndex={index === selectedIndex ? 0 : -1}
    __css={{display:'flex', alignItems:'center', justifyContent:'center', ...styles.tab}}>
    {children}
  </chakra.button>;
}
