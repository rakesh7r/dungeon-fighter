import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

const fontLicenses = ['cinzel', 'barlow-condensed', 'inter']
  .map((font) => readFileSync(`node_modules/@fontsource/${font}/LICENSE`, 'utf8'))
  .join('\n')

export default defineConfig({
  plugins: [
    viteSingleFile(),
    {
      name: 'include-font-licenses',
      transformIndexHtml(html) {
        return html.replace('</body>', `<pre hidden id="font-licenses">${fontLicenses}</pre></body>`)
      },
    },
  ],
  build: { target: 'es2022' },
})
