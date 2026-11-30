import { Link } from "react-router-dom";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";

const sections = [
  {
    title: "1. 麦克风与声音处理",
    text: "仅在您点击开始睡眠并授权后，应用通过麦克风实时分析环境声音和疑似鼾声。声音在当前设备内处理；当前版本不保存原始音频文件、不上传原始音频，也不调用第三方声音识别服务。停止监测或离开监测页面时停止麦克风采集。系统负责处理权限请求，可在 iPhone 设置中撤销授权。请避免在未经他人同意时采集他人的声音。",
  },
  {
    title: "2. 睡眠与鼾声记录",
    text: "开始和结束时间、监测时长、估算睡眠阶段、估算声音强度、疑似鼾声事件及其统计保存在此设备的应用或浏览器本地存储中。应用没有账户、云端同步或将这些记录发送给我们的功能；它们不会被发送至 Lovable 的访问统计。记录保留至您在睡眠历史中删除，或清除应用／浏览器数据。网页与原生应用的存储互相独立；系统备份可能按您的设备设置处理应用数据。",
  },
  {
    title: "3. 电量、屏幕与闹钟",
    text: "在系统支持时，应用读取电量与充电状态以提醒您。iOS 原生版本监测期间会尝试阻止屏幕自动休眠，停止或离开监测页后恢复系统休眠设置。此功能不能阻止手动锁屏，也不保证后台采集或后台闹钟。助眠声音与闹钟在设备内生成；这些设置不向我们上传。",
  },
  {
    title: "4. 网页访问统计",
    text: "发布的网页版使用 Lovable 的访问统计；编辑器预览不计入统计。统计不使用 Cookie，不在访客设备上存储内容，不保留 IP 地址，也不识别访客。记录访问页面、来源、国家、浏览器、操作系统、设备类型、停留时间、页面加载速度、错误以及按钮和链接的点击。当前应用不发送自定义统计事件。详细数据保留 90 天，每日汇总保留一年。",
  },
  {
    title: "5. 访问统计何时记录",
    text: "我们为每位访客记录点击和其他操作，除非您的浏览器发送 Global Privacy Control（全球隐私控制）信号。我们为每位访客统计基本访问数据：访问页面、停留时间、页面速度和错误。这不使用 Cookie，也不识别您的身份。原生应用采用随包资源时不加载 Lovable 托管页面的访问统计脚本；如果改为加载托管网页，则适用上述网页统计说明。",
  },
  {
    title: "6. 托管与其他服务",
    text: "我们的托管服务商会设置一个严格必要的 Cookie，用于确保您加载的每个页面来自同一个网站版本。它不包含您的个人信息，并在 7 天内过期。当前应用没有广告追踪、第三方嵌入内容或用户登录。网页托管及其技术日志由托管服务商处理；设备操作系统负责麦克风权限、本地存储及您启用的系统备份。",
  },
  {
    title: "7. 您的选择",
    text: "您可以拒绝或撤销麦克风权限、停止监测、逐条删除睡眠历史，或清除本地应用／浏览器数据。应用不提供跨设备恢复服务，请注意清除数据可能不可恢复。隐私权利与适用要求因地区而异；上线前应根据运营地区确认最终政策和权利申请流程。",
  },
  {
    title: "8. 健康用途与政策变更",
    text: "本应用不是医疗设备。仅凭环境声音不能可靠判定临床睡眠阶段，显示的分贝未经专业声压校准；睡眠债务、鼾声强度与趋势预测仅作生活习惯参考，不能用于诊断或治疗睡眠呼吸暂停等疾病。如有明显呼吸暂停、白天嗜睡或持续严重打鼾，请咨询医生。增加云同步、音频保存或其他服务前，应更新本政策并按适用要求征求授权。",
  },
];

export default function Privacy() {
  return (
    <main className="max-w-2xl mx-auto px-6 py-8 space-y-7">
      <Button asChild variant="ghost" size="sm"><Link to="/"><ArrowLeft />返回睡眠监测</Link></Button>
      <header className="space-y-3">
        <ShieldCheck className="w-9 h-9 text-primary" />
        <h1 className="text-3xl font-bold">隐私政策</h1>
        <p className="text-muted-foreground">鼾声守护 · Snore Guardian</p>
        <p className="text-sm text-accent">待完善模板：运营者及联系信息已确认，生效日期仍待填写，正式发布前请确认政策内容。</p>
        <p className="text-sm text-muted-foreground">模板更新日期：2026年11月30日 · 生效日期：正式发布时填写</p>
      </header>
      {sections.map((section) => (
        <section key={section.title} className="space-y-3">
          <h2 className="text-lg font-semibold">{section.title}</h2>
          <p className="text-sm leading-7 text-muted-foreground">{section.text}</p>
          {section.title.startsWith("4.") && (
            <p className="text-sm leading-7 text-muted-foreground">Lovable 为我们收集这些数据。<a className="text-primary underline" href="https://lovable.dev/privacy" target="_blank" rel="noreferrer">Lovable 的隐私政策</a>解释了其处理方式。</p>
          )}
        </section>
      ))}
      <section className="space-y-3 border-t border-border pt-6 pb-8">
        <h2 className="text-lg font-semibold">9. 联系我们</h2>
        <p className="text-sm text-muted-foreground">运营者：Chen Yuqing<br />隐私联系邮箱：<a className="text-primary underline break-all" href="mailto:283656314@qq.com">283656314@qq.com</a></p>
      </section>
    </main>
  );
}