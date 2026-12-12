const { withAppDelegate } = require('expo/config-plugins');

// expo-sqlite uses Documents/SQLite on iOS. Exclude the entire directory,
// including the install marker and any database journal or sidecar files.
const marker = '// Fourth Seat offline storage';
const setup = `    ${marker}
    do {
      let manager = FileManager.default
      let documents = try manager.url(for: .documentDirectory, in: .userDomainMask,
                                      appropriateFor: nil, create: true)
      var directory = documents.appendingPathComponent("SQLite", isDirectory: true)
      try manager.createDirectory(at: directory, withIntermediateDirectories: true)
      var values = URLResourceValues()
      values.isExcludedFromBackup = true
      try directory.setResourceValues(values)
    } catch {
      NSLog("Fourth Seat could not exclude offline storage from backup.")
    }
`;

module.exports = (config) =>
  withAppDelegate(config, (entry) => {
    const file = entry.modResults;
    if (file.contents.includes(marker)) return entry;
    const location = '    let delegate = ReactNativeDelegate()';
    if (file.language !== 'swift' || !file.contents.includes(location)) {
      throw new Error('Review the iOS launch hook for private SQLite storage.');
    }
    file.contents = file.contents.replace(location, setup + location);
    return entry;
  });
