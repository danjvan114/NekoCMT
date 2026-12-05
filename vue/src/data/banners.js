/* ===================== 官方动态内容（只改这里） =====================
   pic   图片地址（空则显示浅灰底）
   bq    标签，可写 "冒险 独立游戏" 或 ["冒险","独立游戏"]
   name  名称（压在封面上的标题）
   det   简介，鼠标悬停时显示在底部数据栏左侧
   js    点击后执行的代码，字符串里能拿到 ctx，例："ctx.router.push('/play/1')"
        也可以直接写函数，例如：({ slide }) => window.open(slide.det, '_blank') */
export const BANNERS = [
  {
    pic: 'https://cdn-community.bcmcdn.com/47/community/A7e0BFiHoDm8xoLgwEMZr1xOpGrQV8XRC34GndDNU7I5.avif?hash=FqCEbnyFJrffLMOl_mKXjd6oWhv1',
    bq: 'kitterHub 第三方',
    name: '灵岛',
    det: 'https://lingdaotest.kitter.cn/',
    js: "window.open('https://kitter.cn', '_blank')"
  },
  {
    pic: 'https://store.kittennexpanse.site/files/wshot-i5mq86oe-mvchp67w-0',
    bq: '社区官方',
    name: '点猫网盘',
    det: '支持大文件上传、分享、在线预览',
    js: "window.open('https://store.kittennexpanse.site/work/cd17533581fe', '_blank')"
  },
  {
    pic: '',
    bq: '广告招租',
    name: '广告位招租',
    det: '免费提供广告位，欢迎联系 QQ 2690180230',
    js: "window.open('https://qm.qq.com/q/G14upfWNIm', '_blank')"
  },
  {
    pic: 'https://cdn-community.bcmcdn.com/47/community/yGbwfzAgXTqdziJiyNEPC8BT3rxzGc0KNCfMVHM2kacR.png?hash=Fjh57yZ-ESdsy0vTG8lcyMkYV9lV',
    bq: '',
    name: 'Boxcef Community',
    det: 'Boxcef Community 是一个社区',
    js: "window.open('https://boxcef.top/', '_blank')"
  }
]
