// Production build policy. Preview tooling is opt-in at build/source level,
// never activated by an arbitrary URL fragment in a published build.
// A dedicated local preview build may set developerBuild=true; it uses a
// separate IndexedDB database and cannot see ordinary player profiles.
export const developerBuild = false;
export const profileDatabase = developerBuild ? 'greyline.research.v15.profiles' : 'greyline.profiles';
export const developerSession = hash => developerBuild && hash === '#dev';
