import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { useTranslation } from "react-i18next";
import { Check, Globe } from "lucide-react";
import { changeAppLanguage } from "../i18n";
import { SUPPORTED_LANGUAGES, toAppLanguage, type AppLanguage } from "../i18n/language";
import { cn } from "../utils/cn";

type LanguageSwitcherTone = "light" | "dark";

interface LanguageSwitcherProps {
  /** `dark` sits on the ink-900 admin bar. */
  tone?: LanguageSwitcherTone;
}

const triggerToneClasses: Record<LanguageSwitcherTone, string> = {
  light: "text-ink-600 hover:text-ink-900",
  dark: "text-[#DDE2E9] hover:text-white",
};

function LanguageSwitcher({ tone = "light" }: LanguageSwitcherProps) {
  const { t, i18n } = useTranslation();
  const activeLanguage = toAppLanguage(i18n.language);
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const menuId = useId();

  function focusItem(index: number) {
    const count = SUPPORTED_LANGUAGES.length;
    itemRefs.current[(index + count) % count]?.focus();
  }

  function openMenu(focusIndex = SUPPORTED_LANGUAGES.indexOf(activeLanguage)) {
    setIsOpen(true);
    // The items mount with this render; focus them once they exist.
    requestAnimationFrame(() => focusItem(focusIndex));
  }

  function closeMenu({ restoreFocus }: { restoreFocus: boolean }) {
    setIsOpen(false);
    if (restoreFocus) triggerRef.current?.focus();
  }

  useEffect(() => {
    if (!isOpen) return;
    function handleClickOutside(event: MouseEvent) {
      if (!containerRef.current?.contains(event.target as Node)) setIsOpen(false);
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isOpen]);

  function handleTriggerKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      openMenu();
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      openMenu(SUPPORTED_LANGUAGES.length - 1);
    }
  }

  function handleMenuKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const currentIndex = itemRefs.current.findIndex((item) => item === document.activeElement);
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        focusItem(currentIndex + 1);
        break;
      case "ArrowUp":
        event.preventDefault();
        focusItem(currentIndex - 1);
        break;
      case "Home":
        event.preventDefault();
        focusItem(0);
        break;
      case "End":
        event.preventDefault();
        focusItem(SUPPORTED_LANGUAGES.length - 1);
        break;
      case "Escape":
        event.preventDefault();
        closeMenu({ restoreFocus: true });
        break;
      case "Tab":
        closeMenu({ restoreFocus: false });
        break;
    }
  }

  function selectLanguage(language: AppLanguage) {
    closeMenu({ restoreFocus: true });
    if (language !== activeLanguage) void changeAppLanguage(language);
  }

  return (
    <div ref={containerRef} className="relative flex-none">
      <button
        ref={triggerRef}
        type="button"
        aria-label={t("language.switcherLabel", { language: t(`language.name.${activeLanguage}`) })}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-controls={isOpen ? menuId : undefined}
        onClick={() => (isOpen ? closeMenu({ restoreFocus: false }) : openMenu())}
        onKeyDown={handleTriggerKeyDown}
        className={cn(
          "flex min-h-11 min-w-11 items-center justify-center gap-1.5 px-1.5 text-sm font-semibold",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus",
          triggerToneClasses[tone]
        )}
      >
        <Globe className="size-4.5" aria-hidden="true" />
        <span aria-hidden="true">{t(`language.short.${activeLanguage}`)}</span>
      </button>

      {isOpen && (
        <div
          id={menuId}
          role="menu"
          aria-label={t("language.menuLabel")}
          onKeyDown={handleMenuKeyDown}
          className="absolute top-full right-0 z-20 mt-1 w-40 rounded-lg border border-border bg-surface py-1.5 shadow-elevated"
        >
          {SUPPORTED_LANGUAGES.map((language, index) => {
            const isActive = language === activeLanguage;
            return (
              <button
                key={language}
                ref={(element) => {
                  itemRefs.current[index] = element;
                }}
                type="button"
                role="menuitemradio"
                aria-checked={isActive}
                lang={language}
                tabIndex={-1}
                onClick={() => selectLanguage(language)}
                className={cn(
                  "flex min-h-11 w-full items-center justify-between gap-3 px-3.5 text-left text-sm text-text",
                  "hover:bg-primary-soft focus-visible:bg-primary-soft focus-visible:outline-none",
                  isActive && "font-semibold"
                )}
              >
                {t(`language.name.${language}`)}
                {isActive && <Check className="size-4 text-ink-900" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export { LanguageSwitcher };
export type { LanguageSwitcherProps, LanguageSwitcherTone };
