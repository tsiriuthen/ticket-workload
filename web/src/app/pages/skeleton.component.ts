import { afterNextRender, Component, computed, DestroyRef, ElementRef, inject, input, signal } from '@angular/core';
import { SkeletonModule } from 'primeng/skeleton';
import { I18nService } from '../core/i18n.service';

/** Height of one skeleton line or table row in px; matches --skeleton-row-height in styles/loading.css. */
export const SKELETON_ROW_PX = 48;

/**
 * Skeleton for a part that is loading (REQ-014 BR-3 to BR-7, design T2 and T3). No text or data on screen;
 * screen readers hear "กำลังโหลด" / "Loading".
 *
 * - `fill="page"` (default): lines down to the bottom of the visible area, measured on render and resize (BR-4)
 * - `fill="area"`: a fixed number of lines inside a panel, dialog list or warning slot
 */
@Component({
  selector: 'app-skeleton',
  imports: [SkeletonModule],
  template: `
    <div class="skeleton" [class.skeleton--area]="fill() === 'area'" role="status" aria-busy="true" [attr.data-testid]="testid()">
      <span class="sr-only">{{ i18n.t('loading.label') }}</span>
      <div class="skeleton__lines" aria-hidden="true">
        @for (i of lineList(); track i) {
          <!-- the wrapper holds the row height; p-skeleton sets its own inline height (BR-4) -->
          <div class="skeleton__line"><p-skeleton [width]="i % 3 === 2 ? '60%' : '100%'" height="1.25rem" /></div>
        }
      </div>
    </div>
  `,
})
export class SkeletonComponent {
  protected readonly i18n = inject(I18nService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  readonly testid = input<string | null>(null);
  readonly fill = input<'page' | 'area'>('page');
  /** Lines for `fill="area"`. */
  readonly lines = input(3);

  private readonly measured = signal(Math.ceil(window.innerHeight / SKELETON_ROW_PX));
  protected readonly lineList = computed(() => range(this.fill() === 'area' ? this.lines() : this.measured()));

  constructor() {
    const measure = () => {
      const top = this.host.nativeElement.getBoundingClientRect().top;
      this.measured.set(Math.max(1, Math.ceil((window.innerHeight - top) / SKELETON_ROW_PX)));
    };
    afterNextRender(measure);
    window.addEventListener('resize', measure);
    inject(DestroyRef).onDestroy(() => window.removeEventListener('resize', measure));
  }
}

export function range(n: number): number[] {
  return Array.from({ length: n }, (_, i) => i);
}
