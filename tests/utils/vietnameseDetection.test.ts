import { describe, expect, it } from 'vitest'
import { detectlang } from '@/entrypoints/utils/common'

describe('Vietnamese detection', () => {
  it.each([
    'Mong hỗ trợ phát triển thêm tiếng việt',
    'Hôm nay thời tiết rất đẹp, chúng tôi sẽ đi dạo trong công viên.',
  ])('recognizes Vietnamese text: %s', text => {
    expect(detectlang(text)).toBe('vi')
  })

  it('keeps French and Spanish text distinct from Vietnamese', () => {
    expect(detectlang('Le gouvernement a annoncé de nouvelles mesures pour protéger les forêts.')).toBe('fr')
    expect(detectlang('El gobierno anunció nuevas medidas para proteger los bosques del país.')).toBe('es')
  })
})
