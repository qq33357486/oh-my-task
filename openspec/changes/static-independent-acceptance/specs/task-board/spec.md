# Spec Delta

## MODIFIED Requirements

### Requirement: 窄屏的看板
> 出处：人类的原话『本任务夹一并改 (Recommended)』『归做的 AI (Recommended)』，指的是哪一件事见 proposal「定下的几条」第 4 条；这一条其余的字没动

窗口宽度不到 768 时，看板 SHALL 从上到下排：「等你验收」、需求、执行、已归档，不出横向滚动条。

#### Scenario: 窗口拉窄

- **WHEN** 可视区依次是 320×800、375×800、425×800、360×800、384×832、390×844、414×896
- **THEN** 需求和执行上下排，不出横向滚动条，没有重叠、没有被挡住的（由做的 AI 在 Edge 里量）
