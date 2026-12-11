import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { PillTone } from '../../core/models/country.model';

@Component({
  selector: 'app-status-pill',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span class="pill" [class]="toneClass()" [title]="title() ?? label()" [attr.aria-label]="title() ?? label()">{{ label() }}</span>`,
})
export class StatusPillComponent {
  readonly label = input.required<string>();
  readonly tone = input<PillTone | string>('neutral');
  readonly title = input<string | null>(null);

  protected readonly toneClass = computed(() => this.tone());
}
