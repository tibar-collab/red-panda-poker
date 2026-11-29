import { ChangeDetectionStrategy, Component, input } from '@angular/core';

export type PandaMood = 'idle' | 'waiting' | 'reveal' | 'happy';

/**
 * Das Maskottchen: ein roter Panda als Inline-SVG.
 *  - idle:    entspannt, blinzelt ab und zu
 *  - waiting: schaut neugierig hin und her (es wird geschätzt)
 *  - reveal:  große Augen (Karten sind aufgedeckt)
 *  - happy:   freut sich (alle sind sich einig)
 */
@Component({
  selector: 'app-panda',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class]': '"mood-" + mood()' },
  styleUrl: './panda.scss',
  template: `
    <svg viewBox="0 0 220 190" role="img" [attr.aria-label]="label()">
      <g class="bob">
        <!-- Kopf -->
        <path d="M110 26 L166 38 L208 94 L190 150 L110 184 L30 150 L12 94 L54 38 Z" fill="var(--panda-orange)" />
        <!-- Wangen-Fell -->
        <path d="M12 94 L50 102 L64 130 L48 158 L40 146 L26 152 L28 138 L8 130 Z" fill="var(--panda-white)" />
        <path d="M 208 94 L 170 102 L 156 130 L 172 158 L 180 146 L 194 152 L 192 138 L 212 130 Z" fill="var(--panda-white)" />
        <!-- Augenbrauen -->
        <path d="M58 72 L94 62 L86 80 Z" fill="var(--panda-white)" />
        <path d="M 162 72 L 126 62 L 134 80 Z" fill="var(--panda-white)" />
        <!-- Tränenstreifen -->
        <path d="M64 86 L90 90 L84 112 L76 146 Z" fill="var(--panda-rust)" />
        <path d="M 156 86 L 130 90 L 136 112 L 144 146 Z" fill="var(--panda-rust)" />
        <!-- Schnauze -->
        <path d="M110 102 L146 114 L154 142 L110 174 L66 142 L74 114 Z" fill="var(--panda-white)" />
        <!-- Ohren (vor dem Kopf, kantig) -->
        <g class="ear ear-l"><path d="M20 82 L34 4 L86 36 Z" fill="var(--panda-rust)" /><path d="M34 66 L41 24 L72 42 Z" fill="var(--panda-white)" /><path d="M42 56 L46 36 L62 46 Z" fill="var(--panda-dark)" /></g>
        <g class="ear ear-r"><path d="M 200 82 L 186 4 L 134 36 Z" fill="var(--panda-rust)" /><path d="M 186 66 L 179 24 L 148 42 Z" fill="var(--panda-white)" /><path d="M 178 56 L 174 36 L 158 46 Z" fill="var(--panda-dark)" /></g>

        <!-- Augen -->
        <g class="eyes">
          @switch (mood()) {
            @case ('happy') {
              <path d="M66 98 Q 77 86 88 98" class="eye-line" />
              <path d="M132 98 Q 143 86 154 98" class="eye-line" />
            }
            @case ('reveal') {
              <circle cx="77" cy="98" r="11" fill="var(--panda-dark)" />
              <circle cx="143" cy="98" r="11" fill="var(--panda-dark)" />
              <circle cx="81" cy="94" r="4" fill="#fff" />
              <circle cx="147" cy="94" r="4" fill="#fff" />
            }
            @default {
              <g class="pupils">
                <ellipse class="eye" cx="77" cy="98" rx="8" ry="9" fill="var(--panda-dark)" />
                <ellipse class="eye" cx="143" cy="98" rx="8" ry="9" fill="var(--panda-dark)" />
                <circle cx="80" cy="95" r="2.6" fill="#fff" />
                <circle cx="146" cy="95" r="2.6" fill="#fff" />
              </g>
            }
          }
        </g>

        <!-- Nase & Mund -->
        <path class="nose" d="M96 116 L124 116 L110 132 Z" fill="var(--panda-dark)" />
        @switch (mood()) {
          @case ('happy') {
            <path d="M94 140 Q 110 162 126 140 Z" fill="var(--panda-dark)" />
            <path d="M101 147 Q 110 156 119 147 Q 110 151 101 147 Z" fill="#e8798a" />
          }
          @case ('reveal') {
            <ellipse cx="110" cy="146" rx="7" ry="8" fill="var(--panda-dark)" />
          }
          @default {
            <path d="M110 130 L 110 138 M 110 138 Q 101 146 93 140 M 110 138 Q 119 146 127 140" class="mouth" />
          }
        }
        @if (mood() === 'happy') {
          <ellipse cx="52" cy="128" rx="10" ry="6" fill="#f3a0a0" opacity=".6" />
          <ellipse cx="168" cy="128" rx="10" ry="6" fill="#f3a0a0" opacity=".6" />
        }
      </g>
    </svg>
  `,
})
export class Panda {
  readonly mood = input<PandaMood>('idle');

  protected label() {
    switch (this.mood()) {
      case 'waiting':
        return 'Roter Panda wartet gespannt auf die Schätzungen';
      case 'reveal':
        return 'Roter Panda staunt über die aufgedeckten Karten';
      case 'happy':
        return 'Roter Panda freut sich: alle sind sich einig';
      default:
        return 'Roter Panda';
    }
  }
}
