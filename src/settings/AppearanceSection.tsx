import { useApp } from '../state';
import type { NewArticlesMode, ThemePreference } from '../db/types';
import { Section, SettingGroup } from './Section';
import { InlineMessage, SegmentedControl, SettingRow, Switch } from './controls';
import { createSignal } from 'solid-js';

const NEW_ARTICLES = [
  { value: 'wait', label: 'Wait' },
  { value: 'add', label: 'Add' },
  { value: 'top', label: 'Go to top' },
] as const satisfies readonly { value: NewArticlesMode; label: string }[];

const THEMES = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
] as const satisfies readonly { value: ThemePreference; label: string }[];

export function AppearanceSection() {
  const ctx = useApp();
  const [preferenceError, setPreferenceError] = createSignal(false);
  const [preferenceSaving, setPreferenceSaving] = createSignal(false);
  const saveAutomaticPreference = async (mode: NewArticlesMode) => {
    const previous = ctx.settings().newArticles ?? 'wait';
    setPreferenceError(false);
    setPreferenceSaving(true);
    try {
      await ctx.saveSettingsPatch({ newArticles: mode });
    } catch {
      if (ctx.settings().newArticles !== previous) await ctx.saveSettingsPatch({ newArticles: previous }).catch(() => undefined);
      setPreferenceError(true);
    } finally {
      setPreferenceSaving(false);
    }
  };
  return (
    <Section title="Appearance">
      <SettingGroup>
        <SettingRow label="Theme" description="System follows your device setting.">
          <SegmentedControl
            value={ctx.settings().theme}
            options={THEMES}
            onChange={(theme) => void ctx.saveSettingsPatch({ theme })}
          />
        </SettingRow>
        <SettingRow label="High contrast" description="Stronger text and borders for easier reading.">
          <Switch
            checked={ctx.settings().highContrast}
            onChange={(highContrast) => void ctx.saveSettingsPatch({ highContrast })}
          />
        </SettingRow>
        <SettingRow label="New articles" description="Wait holds new articles until you ask. Add puts them in the list and keeps your place. Go to top also returns you to them when you pause.">
          <SegmentedControl
            value={ctx.settings().newArticles ?? 'wait'}
            options={NEW_ARTICLES}
            onChange={(mode) => { if (!preferenceSaving()) void saveAutomaticPreference(mode); }}
          />
        </SettingRow>
        {preferenceError() && <InlineMessage kind="error">Could not save this preference. Check storage and try again.</InlineMessage>}
      </SettingGroup>
    </Section>
  );
}
