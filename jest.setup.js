/* global jest */
// Mocks globales para módulos nativos usados por el estado de la app.
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

jest.mock('@expo/vector-icons', () => {
  const React = require('react');
  const { Text } = require('react-native');
  const MockIcon = ({ name, ...props }) => React.createElement(Text, props, name);
  return { Ionicons: MockIcon };
});
