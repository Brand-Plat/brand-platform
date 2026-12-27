'use client';
import '@/styles/select-menu.css';

import { useEffect } from 'react';
import { SelectMenu } from './select-menu';

export default function SelectMenus() {
  useEffect(() => {
    const menu = new SelectMenu();
    menu.listen();
    return () => menu.stop();
  }, []);

  return null;
}
