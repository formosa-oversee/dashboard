import { containsTerm } from '../lib/place-records';
import { useMemo, useRef, useState } from 'react';
import {
  Box, Button, Checkbox, HStack, Input, InputGroup, InputLeftElement, Popover, PopoverBody, PopoverContent,
  PopoverFooter, PopoverTrigger, Tag, TagCloseButton, TagLabel, Text, VStack, Wrap, WrapItem
} from '@chakra-ui/react';
import { FiChevronDown, FiSearch } from 'react-icons/fi';

/**
 * 公司複選：可用代號、簡稱或全名搜尋。沒選任何公司等於全部顯示。
 * options: [{ code, label, name, hint }]，label 是畫面上的名稱，name 只拿來搜尋，hint 是灰字說明。
 */
const CompanyMultiSelect = ({ options, value, onChange }) => {
  const [query, setQuery] = useState('');
  const searchRef = useRef(null);
  const triggerRef = useRef(null);
  const selected = useMemo(() => new Set(value), [value]);
  const byCode = useMemo(() => new Map(options.map((o) => [o.code, o])), [options]);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((o) => [o.code, o.label, o.name].some(s=>containsTerm(s,q)));
  }, [options, query]);

  // 依選項順序回傳，標籤列與勾選順序無關，比較好找
  const toggle = (code) => {
    const next = new Set(selected);
    if (next.has(code)) next.delete(code);
    else next.add(code);
    onChange(options.map((o) => o.code).filter((c) => next.has(c)));
  };

  return (
    <Wrap spacing={2} align="center">
      <WrapItem>
        {/* 打開就把游標放在搜尋框；Popover 預設會把焦點給內容區塊本身 */}
        <Popover placement="bottom-start" gutter={6} isLazy initialFocusRef={searchRef} onClose={() => setQuery('')}>
          <PopoverTrigger>
            <Button ref={triggerRef} size="sm" variant="field" rightIcon={<FiChevronDown aria-hidden="true" />}>
              {value.length === 0 ? `全部公司（${options.length}）` : `已選 ${value.length} 家公司`}
            </Button>
          </PopoverTrigger>
          <PopoverContent aria-label="選擇公司" w="min(340px, calc(100vw - 32px))"
            onKeyDown={e => { if (e.key === 'Escape') triggerRef.current?.focus({preventScroll:true}); }}
            bg="var(--control-paper)" borderColor="var(--control-line)" borderRadius="var(--control-radius)" boxShadow="var(--control-shadow)">
            <PopoverBody p={3}>
              <InputGroup size="md" mb={2}>
                <InputLeftElement pointerEvents="none" color="var(--control-active)"><FiSearch aria-hidden="true" /></InputLeftElement>
                <Input
                  ref={searchRef}
                  bg="white" borderColor="var(--control-line)" borderRadius="6px" focusBorderColor="var(--control-ring)"
                  aria-label="搜尋代號或公司名稱"
                  placeholder="搜尋代號或公司名稱"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </InputGroup>
              <VStack spacing={1} align="stretch" maxH="min(300px, 40dvh)" overflowY="auto" pr={1}>
                {matches.map((o) => (
                  <Checkbox
                    key={o.code}
                    colorScheme="green"
                    isChecked={selected.has(o.code)}
                    onChange={() => toggle(o.code)}
                    px={2} py={1} minH="44px" borderRadius="5px"
                    bg={selected.has(o.code) ? 'var(--control-tint)' : undefined}
                    _hover={{bg: 'var(--control-tint)'}}
                    sx={{'.chakra-checkbox__control[data-checked]': {bg:'var(--control-active)', borderColor:'var(--control-active)'}}}
                  >
                    <Box>
                      <Text as="div" fontSize="sm" color="var(--control-ink)"><Box as="span" display="inline-block" minW="3.1em" fontVariantNumeric="tabular-nums">{o.code}</Box> {o.label}</Text>
                      {o.hint && <Text as="div" fontSize="xs" color="gray.500">{o.hint}</Text>}
                    </Box>
                  </Checkbox>
                ))}
                {matches.length === 0 && (
                  <Text fontSize="sm" color="gray.500" py={2}>沒有符合「{query}」的公司</Text>
                )}
              </VStack>
            </PopoverBody>
            <PopoverFooter py={2}>
              <HStack justify="space-between">
                <Text fontSize="xs" color="gray.500">不選等於全部顯示</Text>
                <Button size="xs" variant="ghost" onClick={() => onChange([])} isDisabled={value.length === 0}>
                  清除
                </Button>
              </HStack>
            </PopoverFooter>
          </PopoverContent>
        </Popover>
      </WrapItem>
      {value.map((code) => (
        <WrapItem key={code}>
          <Tag size="md" bg="var(--control-tint)" color="var(--control-ink)" borderRadius="6px">
            <TagLabel>{code} {byCode.get(code)?.label}</TagLabel>
            <TagCloseButton sx={{'@media (pointer:coarse)': {minWidth:'44px', minHeight:'44px', marginInlineEnd:0}}}
              aria-label={`移除 ${byCode.get(code)?.label || code}`} onClick={() => {
              toggle(code);
              triggerRef.current?.focus({preventScroll:true});
            }} />
          </Tag>
        </WrapItem>
      ))}
    </Wrap>
  );
};

export default CompanyMultiSelect;
