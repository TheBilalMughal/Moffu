import { createContext, useContext, useEffect } from 'react';

export const AdminPageTitleContext = createContext<(title: string | null) => void>(() => {});

export function useAdminPageTitle(title: string | null) {
  const setPageTitle = useContext(AdminPageTitleContext);
  useEffect(() => {
    setPageTitle(title);
    return () => setPageTitle(null);
  }, [setPageTitle, title]);
}
