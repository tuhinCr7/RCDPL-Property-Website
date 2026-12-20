import { createContext, useContext, useEffect, useState } from "react";

const LanguageContext = createContext(null);
export const useLanguage = () => useContext(LanguageContext);

export function LanguageProvider({ children }) {
  const [language, setLanguage] = useState(
    () => localStorage.getItem("language") || "en",
  );
  useEffect(() => {
    localStorage.setItem("language", language);
    document.documentElement.lang = language === "bn" ? "bn" : "en";
    document.documentElement.classList.toggle("bangla-mode", language === "bn");
  }, [language]);
  const toggleLanguage = () =>
    setLanguage((current) => (current === "en" ? "bn" : "en"));
  return (
    <LanguageContext.Provider
      value={{
        language,
        setLanguage,
        isBangla: language === "bn",
        toggleLanguage,
      }}
    >
      {children}
    </LanguageContext.Provider>
  );
}
