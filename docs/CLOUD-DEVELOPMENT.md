# 在云端继续开发

这个项目是静态前端。运行和构建不需要交易所密钥；提交到 GitHub 则需要云工作区自己的仓库写入授权。本机 Git Credential Manager 的登录不会自动传给云端，不要复制本机令牌、SSH 私钥或浏览器凭据。

## 准备工作区

在可写的云工作区检出这个仓库，选择包含 `mise.toml` 的分支，安装 [mise](https://mise.jdx.dev/installing-mise.html)。在仓库根目录运行：

```sh
mise install node
mise exec -- node --version
mise exec -- npm ci
mise exec -- npm test
mise exec -- npm run build
```

第一条只选择 Node，版本取自项目配置，不必为个人其他项目安装 Java 或 Python。核对输出与 `mise.toml` 一致。依赖锁指向 `registry.npmmirror.com` 和 `cdn.sheetjs.com`；首次安装 Node 还要允许 Node 下载源。

## 只推功能分支

修改前从选定基线新建自己的分支，例如 `git switch -c work/my-change`。检查、提交本次代码后，可按下面的顺序核对；把分支名替换成自己的。

```sh
git status --short --branch
git push --dry-run origin work/my-change
git push --set-upstream origin work/my-change
git rev-parse HEAD
git ls-remote --heads origin refs/heads/work/my-change
```

最后两条的提交哈希相同，才表示远端已经收到当前提交。公开仓库能读取并不证明能写，dry-run 也不等于推送完成。若遇到授权或审批超时，先核对远端分支，不要反复重推、强推或提交凭据；这里的命令不包含合并或生产部署。
