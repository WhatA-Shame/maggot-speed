export * from './entityShared.ts';
export * from './props.ts';
export * from './tracks.ts';

export { 丑黄蛤蟆模型 } from './entities/toad.ts';
export { 娃娃组装员模型, 跑步假人模型 } from './entities/dummy.ts';
export { 多脚纸箱模型 } from './entities/box.ts';
export { 葱仔仔模型 } from './entities/scallion.ts';
export { 白色大肥蛆模型 } from './entities/maggot.ts';
export { 黄色史莱姆模型 } from './entities/slime.ts';
export { 轮椅大圣模型 } from './entities/monkey.ts';
export { 杯杯菇模型 } from './entities/mushroom.ts';
export { 大脚牛模型 } from './entities/cow.ts';
export { 小肥石模型 } from './entities/stone.ts';
export { 电驴骑手模型 } from './entities/riderBase.ts';
export { 袋鼠单王模型 } from './entities/kangaroo.ts';
export { 警用骑手基类模型, 熊猫警察模型, 狗熊警官模型 } from './entities/policeRiders.ts';
export { 智慧磁铁模型 } from './entities/magnet.ts';
export { 雪松老师模型 } from './entities/cedarTeacher.ts';
export { 漂浮大脑袋模型 } from './entities/boyHead.ts';
export { 漂浮女脑袋模型 } from './entities/girlHead.ts';
export { 半马人模型 } from './entities/horseman.ts';
export { 暴走骷髅模型 } from './entities/skeleton.ts';
export { 椰子保龄球模型 } from './entities/coconut.ts';
export { 纸札弟模型 } from './entities/paperBoy.ts';
export { 小花鞋模型 } from './entities/xiaoHuaXie.ts';
export { 心狠手辣喵模型 } from './entities/blackCat.ts';
export { 巨锹神模型 } from './entities/stagBeetle.ts';
export { 史太郎模型 } from './entities/dungBeetle.ts';
export { 天冬宝模型 } from './entities/frostSprite.ts';
export { 木娃娃模型 } from './entities/woodenDoll.ts';
export { 电光独龙模型 } from './entities/thunderDragon.ts';
export { 转转光标模型 } from './entities/spinCursor.ts';
export { 肥石巨人模型 } from './entities/stoneGolem.ts';
export {
  粪海狂蛆模型,
  熔岩油桶怪模型,
  雪花冰箱精模型,
  穿山甲模型,
  红豆小蘑菇模型,
  金钱贝贝模型,
  苍蝇组长模型,
  苍蝇蛋模型,
  骷髅野牛模型,
} from './entities/mobaJungleNpcs.ts';
export {
  蓝高达战士模型,
  蓝射炮飞船模型,
  蓝磁暴兵模型,
  蓝光剑卫士模型,
  红暴龙骑士模型,
  红狙击弩车模型,
  红长矛手模型,
  红手斧勇士模型,
} from './entities/mobaMinionNpcs.ts';
export {
  仓鼠商人模型,
  蘑菇老登模型,
  小卖部模型,
  图书馆模型,
} from './entities/shopNpcs.ts';
export {
  蓝方主水晶模型,
  蓝方防御塔模型,
  红方主水晶模型,
  红方防御塔模型,
} from './entities/mobaStructures.ts';
export {
  外卖站模型,
  便利店模型,
} from './entities/streetShops.ts';
export { 金针菇模型 } from './entities/enoki.ts';
export { 自热火锅模型 } from './entities/hotpot.ts';

import type { 基类模型 } from './entityShared.ts';
import { 丑黄蛤蟆模型 } from './entities/toad.ts';
import { 娃娃组装员模型 } from './entities/dummy.ts';
import { 多脚纸箱模型 } from './entities/box.ts';
import { 葱仔仔模型 } from './entities/scallion.ts';
import { 白色大肥蛆模型 } from './entities/maggot.ts';
import { 黄色史莱姆模型 } from './entities/slime.ts';
import { 轮椅大圣模型 } from './entities/monkey.ts';
import { 杯杯菇模型 } from './entities/mushroom.ts';
import { 大脚牛模型 } from './entities/cow.ts';
import { 小肥石模型 } from './entities/stone.ts';
import { 袋鼠单王模型 } from './entities/kangaroo.ts';
import { 熊猫警察模型, 狗熊警官模型 } from './entities/policeRiders.ts';
import { 智慧磁铁模型 } from './entities/magnet.ts';
import { 雪松老师模型 } from './entities/cedarTeacher.ts';
import { 漂浮大脑袋模型 } from './entities/boyHead.ts';
import { 漂浮女脑袋模型 } from './entities/girlHead.ts';
import { 半马人模型 } from './entities/horseman.ts';
import { 暴走骷髅模型 } from './entities/skeleton.ts';
import { 椰子保龄球模型 } from './entities/coconut.ts';
import { 纸札弟模型 } from './entities/paperBoy.ts';
import { 小花鞋模型 } from './entities/xiaoHuaXie.ts';
import { 心狠手辣喵模型 } from './entities/blackCat.ts';
import { 巨锹神模型 } from './entities/stagBeetle.ts';
import { 史太郎模型 } from './entities/dungBeetle.ts';
import { 天冬宝模型 } from './entities/frostSprite.ts';
import { 木娃娃模型 } from './entities/woodenDoll.ts';
import { 电光独龙模型 } from './entities/thunderDragon.ts';
import { 转转光标模型 } from './entities/spinCursor.ts';
import { 肥石巨人模型 } from './entities/stoneGolem.ts';
import {
  粪海狂蛆模型,
  熔岩油桶怪模型,
  雪花冰箱精模型,
  穿山甲模型,
  红豆小蘑菇模型,
  金钱贝贝模型,
  苍蝇组长模型,
  苍蝇蛋模型,
  骷髅野牛模型,
} from './entities/mobaJungleNpcs.ts';
import {
  蓝高达战士模型,
  蓝射炮飞船模型,
  蓝磁暴兵模型,
  蓝光剑卫士模型,
  红暴龙骑士模型,
  红狙击弩车模型,
  红长矛手模型,
  红手斧勇士模型,
} from './entities/mobaMinionNpcs.ts';
import {
  仓鼠商人模型,
  蘑菇老登模型,
  小卖部模型,
  图书馆模型,
} from './entities/shopNpcs.ts';
import {
  蓝方主水晶模型,
  蓝方防御塔模型,
  红方主水晶模型,
  红方防御塔模型,
} from './entities/mobaStructures.ts';
import {
  外卖站模型,
  便利店模型,
} from './entities/streetShops.ts';
import { 金针菇模型 } from './entities/enoki.ts';
import { 自热火锅模型 } from './entities/hotpot.ts';

export type 模型分组 = '蓝小兵' | '红小兵' | '建筑' | '野怪' | 'npc' | '角色';

export interface 预设模型元信息 {
  id: string;
  名称: string;
  分组: 模型分组;
  创建: () => 基类模型;
}

export const 预设模型目录: 预设模型元信息[] = [
  // 蓝色小兵套装
  { id: 'npc_blue_gundam', 名称: '蓝高达战士', 分组: '蓝小兵', 创建: () => new 蓝高达战士模型() },
  { id: 'npc_blue_gunship', 名称: '蓝射炮飞船', 分组: '蓝小兵', 创建: () => new 蓝射炮飞船模型() },
  { id: 'npc_blue_shield', 名称: '蓝光剑卫士', 分组: '蓝小兵', 创建: () => new 蓝光剑卫士模型() },
  { id: 'npc_blue_tesla', 名称: '蓝磁暴兵', 分组: '蓝小兵', 创建: () => new 蓝磁暴兵模型() },
  // 红色小兵套装
  { id: 'npc_red_rex', 名称: '红暴龙骑士', 分组: '红小兵', 创建: () => new 红暴龙骑士模型() },
  { id: 'npc_red_ballista', 名称: '红狙击弩车', 分组: '红小兵', 创建: () => new 红狙击弩车模型() },
  { id: 'npc_red_spear', 名称: '红长矛手', 分组: '红小兵', 创建: () => new 红长矛手模型() },
  { id: 'npc_red_axe', 名称: '红手斧勇士', 分组: '红小兵', 创建: () => new 红手斧勇士模型() },
  // 阵营与功能建筑
  { id: 'npc_blue_nexus', 名称: '蓝方主水晶', 分组: '建筑', 创建: () => new 蓝方主水晶模型() },
  { id: 'npc_blue_tower', 名称: '蓝方防御塔', 分组: '建筑', 创建: () => new 蓝方防御塔模型() },
  { id: 'npc_red_nexus', 名称: '红方主水晶', 分组: '建筑', 创建: () => new 红方主水晶模型() },
  { id: 'npc_red_tower', 名称: '红方防御塔', 分组: '建筑', 创建: () => new 红方防御塔模型() },
  { id: 'npc_canteen_shop', 名称: '小卖部', 分组: '建筑', 创建: () => new 小卖部模型() },
  { id: 'npc_library_shop', 名称: '图书馆', 分组: '建筑', 创建: () => new 图书馆模型() },
  { id: 'npc_delivery_station', 名称: '外卖站', 分组: '建筑', 创建: () => new 外卖站模型() },
  { id: 'npc_convenience_store', 名称: '便利店', 分组: '建筑', 创建: () => new 便利店模型() },
  // 野怪（等级从大到小）
  { id: 'npc_stone_golem', 名称: '肥石巨人', 分组: '野怪', 创建: () => new 肥石巨人模型() },
  { id: 'npc_dung_wyrm', 名称: '粪海狂蛆', 分组: '野怪', 创建: () => new 粪海狂蛆模型() },
  { id: 'npc_lava_barrel', 名称: '熔岩油桶怪', 分组: '野怪', 创建: () => new 熔岩油桶怪模型() },
  { id: 'npc_frost_fridge', 名称: '雪花冰箱精', 分组: '野怪', 创建: () => new 雪花冰箱精模型() },
  { id: 'npc_skull_buffalo', 名称: '骷髅野牛', 分组: '野怪', 创建: () => new 骷髅野牛模型() },
  { id: 'npc_pangolin', 名称: '穿山甲', 分组: '野怪', 创建: () => new 穿山甲模型() },
  { id: 'npc_red_mushroom', 名称: '红豆小蘑菇', 分组: '野怪', 创建: () => new 红豆小蘑菇模型() },
  { id: 'npc_gold_clam', 名称: '金钱贝贝', 分组: '野怪', 创建: () => new 金钱贝贝模型() },
  { id: 'npc_fly_boss', 名称: '苍蝇组长', 分组: '野怪', 创建: () => new 苍蝇组长模型() },
  { id: 'npc_fly_egg', 名称: '苍蝇蛋', 分组: '野怪', 创建: () => new 苍蝇蛋模型() },
  // NPC
  { id: 'wooddoll', 名称: '木娃娃', 分组: 'npc', 创建: () => new 木娃娃模型() },
  { id: 'panda', 名称: '熊猫警察', 分组: 'npc', 创建: () => new 熊猫警察模型() },
  { id: 'bear', 名称: '狗熊警官', 分组: 'npc', 创建: () => new 狗熊警官模型() },
  { id: 'npc_hamster_shopkeeper', 名称: '仓鼠商人', 分组: 'npc', 创建: () => new 仓鼠商人模型() },
  { id: 'npc_mushroom_librarian', 名称: '蘑菇老登', 分组: 'npc', 创建: () => new 蘑菇老登模型() },
  { id: 'npc_xiaohuaxie', 名称: '小花鞋', 分组: 'npc', 创建: () => new 小花鞋模型() },
  { id: 'npc_enoki', 名称: '金针菇', 分组: 'npc', 创建: () => new 金针菇模型() },
  { id: 'npc_self_hotpot', 名称: '自热火锅', 分组: 'npc', 创建: () => new 自热火锅模型() },
  // 普通角色
  { id: 'frog', 名称: '丑黄蛤蟆', 分组: '角色', 创建: () => new 丑黄蛤蟆模型() },
  { id: 'mannequin', 名称: '娃娃组装员', 分组: '角色', 创建: () => new 娃娃组装员模型() },
  { id: 'box', 名称: '多脚纸箱', 分组: '角色', 创建: () => new 多脚纸箱模型() },
  { id: 'scallion', 名称: '葱仔仔', 分组: '角色', 创建: () => new 葱仔仔模型() },
  { id: 'maggot', 名称: '白色大肥蛆', 分组: '角色', 创建: () => new 白色大肥蛆模型() },
  { id: 'slime', 名称: '黄色史莱姆', 分组: '角色', 创建: () => new 黄色史莱姆模型() },
  { id: 'monkey', 名称: '轮椅大圣', 分组: '角色', 创建: () => new 轮椅大圣模型() },
  { id: 'mushroom', 名称: '杯杯菇', 分组: '角色', 创建: () => new 杯杯菇模型() },
  { id: 'cow', 名称: '大脚牛', 分组: '角色', 创建: () => new 大脚牛模型() },
  { id: 'stone', 名称: '小肥石', 分组: '角色', 创建: () => new 小肥石模型() },
  { id: 'kangaroo', 名称: '袋鼠单王', 分组: '角色', 创建: () => new 袋鼠单王模型() },
  { id: 'magnet', 名称: '智慧磁铁', 分组: '角色', 创建: () => new 智慧磁铁模型() },
  { id: 'boxtree', 名称: '雪松老师', 分组: '角色', 创建: () => new 雪松老师模型() },
  { id: 'bighead', 名称: '漂浮大脑袋', 分组: '角色', 创建: () => new 漂浮大脑袋模型() },
  { id: 'girlhead', 名称: '漂浮女脑袋', 分组: '角色', 创建: () => new 漂浮女脑袋模型() },
  { id: 'horseman', 名称: '半马人', 分组: '角色', 创建: () => new 半马人模型() },
  { id: 'skeleton', 名称: '暴走骷髅', 分组: '角色', 创建: () => new 暴走骷髅模型() },
  { id: 'coconut', 名称: '椰子保龄球', 分组: '角色', 创建: () => new 椰子保龄球模型() },
  { id: 'paperboy', 名称: '纸札弟', 分组: '角色', 创建: () => new 纸札弟模型() },
  { id: 'blackcat', 名称: '心狠手辣喵', 分组: '角色', 创建: () => new 心狠手辣喵模型() },
  { id: 'stagbeetle', 名称: '巨锹神', 分组: '角色', 创建: () => new 巨锹神模型() },
  { id: 'dungbeetle', 名称: '史太郎', 分组: '角色', 创建: () => new 史太郎模型() },
  { id: 'tiandongbao', 名称: '天冬宝', 分组: '角色', 创建: () => new 天冬宝模型() },
  { id: 'thunderdragon', 名称: '电光独龙', 分组: '角色', 创建: () => new 电光独龙模型() },
  { id: 'spincursor', 名称: '转转光标', 分组: '角色', 创建: () => new 转转光标模型() },
];

export const 所有预设模型: (() => 基类模型)[] = 预设模型目录.map((项) => 项.创建);
