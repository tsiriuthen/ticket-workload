import { afterNextRender, Component, DestroyRef, Directive, ElementRef, inject, input, signal } from '@angular/core';
import { SkeletonModule } from 'primeng/skeleton';
import { I18nService } from '../core/i18n.service';
import { range, SKELETON_ROW_PX } from './skeleton.component';

/**
 * Row items for a skeleton table body, counted from 1: `p-table` renders a body row only when its row data is
 * truthy, so a row item of 0 would drop the first row and with it the screen-reader label (REQ-014 BR-7).
 */
function fillRows(n: number): number[] {
  return range(n).map((i) => i + 1);
}

/**
 * Put on a `p-table` (`appFillRows #fill="fillRows"`): `fill.rows()` is one item per skeleton row needed to
 * reach the bottom of the visible area below the header (REQ-014 BR-4, design T3). Bind the table's value to
 * it while loading, so the real header stays (BR-3).
 */
@Directive({ selector: '[appFillRows]', exportAs: 'fillRows' })
export class FillRowsDirective {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  readonly rows = signal(fillRows(Math.ceil(window.innerHeight / SKELETON_ROW_PX)));

  constructor() {
    const measure = () => {
      const top = this.host.nativeElement.getBoundingClientRect().top;
      // one row's worth for the header
      this.rows.set(fillRows(Math.max(1, Math.ceil((window.innerHeight - top) / SKELETON_ROW_PX) - 1)));
    };
    afterNextRender(measure);
    window.addEventListener('resize', measure);
    inject(DestroyRef).onDestroy(() => window.removeEventListener('resize', measure));
  }
}

/**
 * One skeleton row in a table body: `<tr appSkeletonRow [cols]="7" [first]="i === 0" testid="todo-loading">`.
 * The first row carries the screen-reader label and the test id (BR-7).
 */
@Component({
  selector: 'tr[appSkeletonRow]',
  imports: [SkeletonModule],
  host: { class: 'skeleton-row', '[attr.data-testid]': 'first() ? testid() : null', '[attr.aria-busy]': 'first() ? "true" : null' },
  template: `
    @for (c of colList(); track c) {
      <td>
        @if (first() && c === 0) { <span class="sr-only" role="status">{{ i18n.t('loading.label') }}</span> }
        <p-skeleton aria-hidden="true" [width]="c === 0 ? '80%' : '60%'" height="1.25rem" />
      </td>
    }
  `,
})
export class SkeletonRowComponent {
  protected readonly i18n = inject(I18nService);
  readonly cols = input.required<number>();
  readonly first = input(false);
  readonly testid = input<string | null>(null);
  protected colList(): number[] {
    return range(this.cols());
  }
}
