import { ref } from 'vue'

/* 全站背景图：点卡片时把它自己的封面放上去，进个人主页时换成主页头图。
   只有一份状态，谁设谁换；同一时刻只有一张背景。

   fit 决定怎么铺：
     top   卡片封面，宽度铺满、从顶部开始，超出视口的部分裁在下面
     cover 头图 / 风景这种整幅图，按屏铺满更自然 */
const image = ref('')
const fit = ref('top')

export function useBackdrop() {
  function setBackdrop(url, mode = 'top') {
    if (!url) return
    image.value = url
    fit.value = mode
  }

  function clearBackdrop() {
    image.value = ''
    fit.value = 'top'
  }

  return { image, fit, setBackdrop, clearBackdrop }
}
