import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import type { SourcedParts } from '../../core/format';

/**
 * Renders a sourced value: display text, optional notes subtext and cited
 * source ids — the Angular equivalent of the legacy `formatSourcedInline`.
 */
@Component({
  selector: 'app-sourced-value',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    {{ parts().display }}@if (parts().notes) {
      <span class="subtext">{{ parts().notes }}</span>
    }@if (parts().sourceIds.length) {
      <span class="source-ids">{{ parts().sourceIds.join(', ') }}</span>
    }
  `,
})
export class SourcedValueComponent {
  readonly parts = input.required<SourcedParts>();
}
