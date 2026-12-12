import tseslint from 'typescript-eslint'

const lines = { skipBlankLines: true, skipComments: true }
export default [
  ...tseslint.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    rules: {
      'max-lines-per-function': ['warn', { max: 25, ...lines }],
      'max-lines': ['warn', { max: 150, ...lines }],
    },
  },
]
