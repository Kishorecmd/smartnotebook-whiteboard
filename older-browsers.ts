import postcss, { type AtRule, type ChildNode, type Container, type Declaration, type Rule } from 'postcss'
import type { Plugin } from 'vite'

// The oldest browsers the board is built for. LG TVs from 2022 have Chrome 87; Samsung TVs from 2022 have Chrome 94.
export const OLDEST_BROWSERS = ['chrome87', 'edge87', 'firefox91', 'safari14.1']

/** Adds `count` ids' worth of weight to a selector without changing what it matches. */
const heavier = (selector: string, count: number) =>
  selector.replace(/^(\*|[a-zA-Z][\w-]*)?/, (start) => start + ':not(#\\#)'.repeat(count))

/** Changes whole rules only: the frames inside @keyframes are not selectors, and nested rules follow their parent. */
const eachTopRule = (nodes: ChildNode[], change: (rule: Rule) => void) => {
  for (const node of nodes) {
    if (node.type === 'rule') change(node)
    else if (node.type === 'atrule' && !/keyframes$|^(font-face|property|page)$/.test(node.name)) eachTopRule(node.nodes ?? [], change)
  }
}

const weigh = (rule: Rule, count: number) => { rule.selectors = rule.selectors.map((selector) => heavier(selector, count)) }

/**
 * Browsers before Chrome 99 skip everything inside @layer, which is all of Tailwind. This takes the rules out of their
 * layers and keeps the same winners: the app's own rules get extra weight so that they still beat Tailwind's, and
 * `!important` rules, whose order is reversed between layers, get more weight again.
 */
const flattenLayers = (root: Container) => {
  const own = (root.nodes ?? []).filter((node) => !(node.type === 'atrule' && node.name === 'layer'))
  eachTopRule(own, (rule) => weigh(rule, 1))
  root.each((node) => {
    if (node.type !== 'atrule' || node.name !== 'layer') return
    if (!node.nodes) { node.remove(); return }
    const importantWeight = node.params === 'utilities' ? 2 : 3
    eachTopRule(node.nodes, (rule) => {
      const important = rule.nodes.filter((child): child is Declaration => child.type === 'decl' && !!child.important)
      if (!important.length) return
      const strong = rule.clone({ nodes: [] })
      strong.append(important.map((declaration) => declaration.clone()))
      weigh(strong, importantWeight)
      important.forEach((declaration) => declaration.remove())
      rule.after(strong)
      if (!rule.nodes.length) rule.remove()
    })
    node.replaceWith(node.nodes)
  })
}

/** Writes `:where(X)` as plain `X`. Returns null when the list inside cannot be written that way. */
const withoutWhere = (selector: string): string | null => {
  let result = selector
  for (let start = result.indexOf(':where('); start >= 0; start = result.indexOf(':where(')) {
    let depth = 0
    let end = start + 6
    for (; end < result.length; end++) {
      if (result[end] === '(') depth++
      else if (result[end] === ')' && --depth === 0) break
    }
    const inside = result.slice(start + 7, end)
    if (postcss.list.comma(inside).length > 1) return null
    result = result.slice(0, start) + inside + result.slice(end + 1)
  }
  return result
}

const supports = (params: string, nodes: ChildNode[]): AtRule => {
  const block = postcss.atRule({ name: 'supports', params })
  block.append(nodes)
  return block
}

const addFallbacks = (root: Container) => {
  root.walkDecls((declaration) => {
    // Chrome 108 and later: the part of the screen left over by the browser's own bars.
    if (/\ddvh/.test(declaration.value)) {
      const previous = declaration.prev()
      if (previous?.type !== 'decl' || previous.prop !== declaration.prop) {
        declaration.cloneBefore({ value: declaration.value.replace(/(\d)dvh/g, '$1vh') })
      }
    }
    if (declaration.prop === 'overflow' && declaration.value === 'clip') declaration.cloneBefore({ value: 'hidden' })
  })
  // Chrome 104 and later: `translate` and `scale` as their own properties. Tailwind keeps their values in variables.
  root.walkRules((rule) => {
    const moves = rule.nodes.filter((child): child is Declaration => child.type === 'decl' && (child.prop === 'translate' || child.prop === 'scale'))
    if (!moves.length || (rule.parent as AtRule | undefined)?.name?.endsWith('keyframes')) return
    const usesVariables = moves.some((move) => move.value.includes('--tw-'))
    const value = usesVariables
      ? 'translate(var(--tw-translate-x,0),var(--tw-translate-y,0)) scale(var(--tw-scale-x,1),var(--tw-scale-y,1))'
      : moves.map((move) => `${move.prop}(${move.value.trim().split(/\s+(?![^(]*\))/).join(',')})`).join(' ')
    rule.after(supports('not (translate: 0 0)', [rule.clone({ nodes: [] }).append(postcss.decl({ prop: 'transform', value }))]))
  })
  // Chrome 88 and later: aspect-ratio. A square with a known width can be given the same height instead.
  root.walkDecls('aspect-ratio', (declaration) => {
    const rule = declaration.parent as Rule
    const width = rule.nodes.find((child): child is Declaration => child.type === 'decl' && child.prop === 'width')
    if (declaration.value !== '1' || !width || /%|auto/.test(width.value)) return
    rule.after(supports('not (aspect-ratio: 1)', [rule.clone({ nodes: [] }).append(postcss.decl({ prop: 'height', value: width.value }))]))
  })
  // Chrome 88 and later: :where().
  root.walkRules((rule) => {
    if (!rule.selector.includes(':where(')) return
    const selectors = rule.selectors.map(withoutWhere)
    if (selectors.some((selector) => selector === null)) return
    rule.after(supports('not selector(:where(a))', [rule.clone({ selectors: selectors as string[] })]))
  })
}

export const styleForOlderBrowsers = (css: string, from?: string) => {
  const root = postcss.parse(css, { from })
  flattenLayers(root)
  addFallbacks(root)
  return root.toString()
}

/** Must come straight after tailwindcss(), so that it receives Tailwind's finished styles. */
export const olderBrowserStyles = (): Plugin => ({
  name: 'older-browser-styles',
  enforce: 'pre',
  transform(code, id) {
    if (!/\.css(\?|$)/.test(id) || /[?&](raw|url)\b/.test(id) || id.includes('node_modules')) return
    return { code: styleForOlderBrowsers(code, id), map: null }
  },
})
