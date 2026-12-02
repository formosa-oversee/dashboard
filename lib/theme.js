import { extendTheme } from '@chakra-ui/react';

const theme = extendTheme({
  colors: {
    brand: {
      50: '#e6f6e6',
      100: '#c6e9c6',
      200: '#a5dba5',
      300: '#83cd83',
      400: '#62c062',
      500: '#41b341',
      600: '#328932',
      700: '#236023',
      800: '#143614',
      900: '#051d05',
    },
  },
  fonts: {
    heading: '"Noto Sans TC", "PingFang TC", "Microsoft JhengHei", system-ui, sans-serif',
    body: '"Noto Sans TC", "PingFang TC", "Microsoft JhengHei", system-ui, sans-serif',
  },
  components: {
    Button: {
      baseStyle: {
        fontWeight: 550,
      },
      variants: {
        field: {
          color: 'var(--control-ink)', bg: 'var(--control-paper)', border: '1px solid',
          borderColor: 'var(--control-line)', borderRadius: 'var(--control-radius)',
          minH: 'var(--control-height)', px: 3, fontSize: 'sm',
          _hover: { bg: 'var(--control-paper)', borderColor: 'var(--control-active)' },
          _expanded: { bg: 'var(--control-tint)', borderColor: 'var(--control-active)' },
          _focusVisible: { outline: '2px solid var(--control-ring)', outlineOffset: '2px' },
        },
        primary: {
          bg: 'brand.500',
          color: 'white',
          _hover: {
            bg: 'brand.600',
          },
        },
      },
    },
  },
});

export default theme;
