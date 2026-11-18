import { describe, expect, it } from 'vitest';
import { isPublicInfrastructurePath } from '../../server/utils/authentication-gate';

describe('authentication gate public infrastructure paths', () => {
  it('allows locale message assets without allowing similarly prefixed paths', () => {
    expect(isPublicInfrastructurePath('/_i18n/8c14f532/de/messages.json')).toBe(true);
    expect(isPublicInfrastructurePath('/_i18n-other/de/messages.json')).toBe(false);
  });
});
