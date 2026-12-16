# Core

Shared TypeScript and CSS for application libraries. `@fae-suite/core` provides state, localization, navigation, and browser primitives without any runtime dependencies.

- **State and locale** for controlled values, selection, request coordination, and number and date formatting.
- **Browser primitives** for menus, dialogs, overlays, tabs, and scroll areas.
- **Theme and motion** resources shared by the component libraries.

## Install

| npm | pnpm | Yarn | Bun |
| --- | --- | --- | --- |
| `npm install @fae-suite/core` | `pnpm add @fae-suite/core` | `yarn add @fae-suite/core` | `bun add @fae-suite/core` |

## Change the page size

Click to increase the page size by 25.

<details>
<summary>TypeScript</summary>

```html
<div id="size"></div>
<script type="module" src="./main.ts"></script>
```

```ts
import { ControllableValue } from '@fae-suite/core/state';

const host = document.querySelector<HTMLElement>('#size')!;
const size = new ControllableValue(25);
const button = document.createElement('button');
button.type = 'button';
host.append(button);
button.textContent = String(size.value);
button.onclick = () => {
  size.set(size.value + 25);
  button.textContent = String(size.value);
};
export const dispose = () => button.remove();
```

</details>

<details>
<summary>React</summary>

```tsx
import { useEffect, useRef } from 'react';
import { ControllableValue } from '@fae-suite/core/state';

function showSize(host: HTMLElement) {
  const size = new ControllableValue(25);
  const button = document.createElement('button');
  button.type = 'button';
  host.append(button);
  button.textContent = String(size.value);
  button.onclick = () => {
    size.set(size.value + 25);
    button.textContent = String(size.value);
  };
  return () => button.remove();
}

export default function PageSize() {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => showSize(host.current!), []);
  return <div ref={host} />;
}
```

</details>

<details>
<summary>Vue</summary>

```vue
<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount } from 'vue';
import { ControllableValue } from '@fae-suite/core/state';

function showSize(host: HTMLElement) {
  const size = new ControllableValue(25);
  const button = document.createElement('button');
  button.type = 'button';
  host.append(button);
  button.textContent = String(size.value);
  button.onclick = () => {
    size.set(size.value + 25);
    button.textContent = String(size.value);
  };
  return () => button.remove();
}

const host = ref<HTMLDivElement>();
let dispose: (() => void) | undefined;
onMounted(() => { dispose = showSize(host.value!); });
onBeforeUnmount(() => dispose?.());
</script>

<template><div ref="host"></div></template>
```

</details>

<details>
<summary>Angular</summary>

```ts
import { Component, ElementRef, ViewChild } from '@angular/core';
import { ControllableValue } from '@fae-suite/core/state';

function showSize(host: HTMLElement) {
  const size = new ControllableValue(25);
  const button = document.createElement('button');
  button.type = 'button';
  host.append(button);
  button.textContent = String(size.value);
  button.onclick = () => {
    size.set(size.value + 25);
    button.textContent = String(size.value);
  };
  return () => button.remove();
}

@Component({
  selector: 'page-size',
  standalone: true,
  template: '<div #host></div>',
})
export class PageSize {
  @ViewChild('host') host!: ElementRef<HTMLDivElement>;
  private dispose?: () => void;
  ngAfterViewInit() { this.dispose = showSize(this.host.nativeElement); }
  ngOnDestroy() { this.dispose?.(); }
}
```

</details>

<details>
<summary>Web Components</summary>

```html
<page-size></page-size>
<script type="module" src="./main.ts"></script>
```

```ts
import { ControllableValue } from '@fae-suite/core/state';

function showSize(host: HTMLElement) {
  const size = new ControllableValue(25);
  const button = document.createElement('button');
  button.type = 'button';
  host.append(button);
  button.textContent = String(size.value);
  button.onclick = () => {
    size.set(size.value + 25);
    button.textContent = String(size.value);
  };
  return () => button.remove();
}

class PageSize extends HTMLElement {
  private dispose?: () => void;
  connectedCallback() { this.dispose = showSize(this); }
  disconnectedCallback() { this.dispose?.(); }
}

customElements.define('page-size', PageSize);
```

</details>

## Build from source

Node.js 22+

| npm | pnpm | Yarn | Bun |
| --- | --- | --- | --- |
| `npm ci` | `pnpm install` | `yarn install` | `bun install` |
| `npm run build` | `pnpm run build` | `yarn run build` | `bun run build` |
| `npm test` | `pnpm test` | `yarn test` | `bun run test` |
| `npm run check:package` | `pnpm run check:package` | `yarn run check:package` | `bun run check:package` |

## Release

Commit and push the version bump to the default branch. Run the release command with npm publish access and either a GitHub Git credential or `GH_TOKEN` with repository write access. The command checks the package, publishes it to npm, and creates the matching GitHub release once the public archive is available. Rerun the command at the same commit to finish an interrupted release.

| npm | pnpm | Yarn | Bun |
| --- | --- | --- | --- |
| `npm run release` | `pnpm run release` | `yarn run release` | `bun run release` |

## License

[MIT](LICENSE)
