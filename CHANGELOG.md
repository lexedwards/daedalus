# Changelog

## [1.3.0](https://github.com/lexedwards/daedalus/compare/v1.2.0...v1.3.0) (2027-01-01)


### Features

* **pr-delivery:** follow post-merge workflows through the gate ([#142](https://github.com/lexedwards/daedalus/issues/142)) ([dce198c](https://github.com/lexedwards/daedalus/commit/dce198c147249d9b45205da68b2250fbb5eed58c)), closes [#139](https://github.com/lexedwards/daedalus/issues/139)
* **skills:** report material changes, not every completion ([#143](https://github.com/lexedwards/daedalus/issues/143)) ([c951dae](https://github.com/lexedwards/daedalus/commit/c951daeb4385314847a5ff2b417209b5a64c208d)), closes [#140](https://github.com/lexedwards/daedalus/issues/140)


### Bug Fixes

* **skills:** verify candidate identity before investigating ([#141](https://github.com/lexedwards/daedalus/issues/141)) ([77bcd52](https://github.com/lexedwards/daedalus/commit/77bcd52e8aa750d9ecba999337089f3c7a43739c)), closes [#138](https://github.com/lexedwards/daedalus/issues/138)

## [1.2.0](https://github.com/lexedwards/daedalus/compare/v1.1.0...v1.2.0) (2026-12-29)


### Features

* **skills:** fit agent permissions to representative tasks ([#134](https://github.com/lexedwards/daedalus/issues/134)) ([20a0c56](https://github.com/lexedwards/daedalus/commit/20a0c56d04cc9d7da9b59743a4f6a37c88fd4100)), closes [#133](https://github.com/lexedwards/daedalus/issues/133)


### Bug Fixes

* **agents:** review what work discloses to its audience ([#137](https://github.com/lexedwards/daedalus/issues/137)) ([d74184f](https://github.com/lexedwards/daedalus/commit/d74184fce3d466e73762e0ef9730501c071aca74)), closes [#131](https://github.com/lexedwards/daedalus/issues/131)


### Maintenance

* **skills:** add a local skill for shipping plugin changes ([#135](https://github.com/lexedwards/daedalus/issues/135)) ([96b0b72](https://github.com/lexedwards/daedalus/commit/96b0b72c4a9ffec62d8203f37ab2db766b9be125)), closes [#132](https://github.com/lexedwards/daedalus/issues/132)

## [1.1.0](https://github.com/lexedwards/daedalus/compare/v1.0.1...v1.1.0) (2026-12-26)


### Features

* **agents:** give peer-reviewer an open shell ([#129](https://github.com/lexedwards/daedalus/issues/129)) ([5bdf972](https://github.com/lexedwards/daedalus/commit/5bdf97204695cfbbdbaf1b8d067c0a411381e989)), closes [#126](https://github.com/lexedwards/daedalus/issues/126)

## [1.0.1](https://github.com/lexedwards/daedalus/compare/v1.0.0...v1.0.1) (2026-12-26)


### Bug Fixes

* **agents:** let peer-reviewer reach the work and start from a neutral prompt ([#127](https://github.com/lexedwards/daedalus/issues/127)) ([fefb17b](https://github.com/lexedwards/daedalus/commit/fefb17b4e377595c93c017bb23d1fd38bf3f33ec)), closes [#126](https://github.com/lexedwards/daedalus/issues/126)

## [1.0.0](https://github.com/lexedwards/daedalus/compare/v0.10.0...v1.0.0) (2026-12-26)


### ⚠ BREAKING CHANGES

* **agents:** the bundled reviewer agent is now peer-reviewer. Custom reviewer overrides no longer apply to it; rename them to peer-reviewer.

### Features

* **agents:** add a security-analyst agent ([#122](https://github.com/lexedwards/daedalus/issues/122)) ([87d7796](https://github.com/lexedwards/daedalus/commit/87d7796e4148d7560c1eee503659e354b638a542)), closes [#119](https://github.com/lexedwards/daedalus/issues/119)
* **agents:** replace reviewer with peer-reviewer ([#125](https://github.com/lexedwards/daedalus/issues/125)) ([30d6053](https://github.com/lexedwards/daedalus/commit/30d60530fc7368b6d27b9090716a32d34aa03415)), closes [#120](https://github.com/lexedwards/daedalus/issues/120)
* **skills:** add setup-models to record model preferences by role ([#123](https://github.com/lexedwards/daedalus/issues/123)) ([4f0fd24](https://github.com/lexedwards/daedalus/commit/4f0fd242f1346c02eae42ae82e0ca003b774c19c)), closes [#121](https://github.com/lexedwards/daedalus/issues/121)

## [0.10.0](https://github.com/lexedwards/daedalus/compare/v0.9.0...v0.10.0) (2026-12-16)


### Features

* **skills:** add measurement and iteration principles and a Hillclimb workflow ([#116](https://github.com/lexedwards/daedalus/issues/116)) ([d73ab2a](https://github.com/lexedwards/daedalus/commit/d73ab2af67f9daf2d0bf33f8f4cbf95966bde3b9)), closes [#113](https://github.com/lexedwards/daedalus/issues/113)
* **skills:** close hand-backs with the outcome and load guidance by stage ([#118](https://github.com/lexedwards/daedalus/issues/118)) ([8519767](https://github.com/lexedwards/daedalus/commit/85197670b5abaed7bfdfb2a0f281bbe5618a0e5a)), closes [#112](https://github.com/lexedwards/daedalus/issues/112)


### Refactoring

* **skills:** move retrospective closure suggestion into a principle ([#115](https://github.com/lexedwards/daedalus/issues/115)) ([974f594](https://github.com/lexedwards/daedalus/commit/974f594442a8f2c5cd887ea811c2738f5347c144)), closes [#114](https://github.com/lexedwards/daedalus/issues/114)

## [0.9.0](https://github.com/lexedwards/daedalus/compare/v0.8.0...v0.9.0) (2026-12-12)


### Features

* **agents:** make minion the default worker on every harness ([#105](https://github.com/lexedwards/daedalus/issues/105)) ([53c8fbf](https://github.com/lexedwards/daedalus/commit/53c8fbfe609a8e40a143776d73f0299733536e43)), closes [#102](https://github.com/lexedwards/daedalus/issues/102)
* **skills:** add a PR watcher to PR Delivery ([#109](https://github.com/lexedwards/daedalus/issues/109)) ([5547876](https://github.com/lexedwards/daedalus/commit/5547876a79492e03448bf752f09cf120d88f057f)), closes [#101](https://github.com/lexedwards/daedalus/issues/101)
* **skills:** add a principle for agreeing the definition of done ([#103](https://github.com/lexedwards/daedalus/issues/103)) ([d297e15](https://github.com/lexedwards/daedalus/commit/d297e15fdd9d91d5d0e0ca3209a5fa5da1aebab4)), closes [#97](https://github.com/lexedwards/daedalus/issues/97)
* **skills:** add a principle for disposing of task-owned resources ([#107](https://github.com/lexedwards/daedalus/issues/107)) ([f4e8981](https://github.com/lexedwards/daedalus/commit/f4e8981b1d3c8b8cfda895f44fdee3d3b3cca1f7)), closes [#100](https://github.com/lexedwards/daedalus/issues/100)
* **skills:** add a read-only workspace audit for owned resources ([#110](https://github.com/lexedwards/daedalus/issues/110)) ([54a7b2e](https://github.com/lexedwards/daedalus/commit/54a7b2e188d7064d1789799a5b6b5689e703bfce)), closes [#101](https://github.com/lexedwards/daedalus/issues/101)
* **skills:** follow a PR through to its agreed delivery gate ([#104](https://github.com/lexedwards/daedalus/issues/104)) ([a3ddc38](https://github.com/lexedwards/daedalus/commit/a3ddc3834c7db1891a73091936a277153ff9f6c8)), closes [#96](https://github.com/lexedwards/daedalus/issues/96)
* **skills:** keep the active tracked item through compaction and concurrency ([#106](https://github.com/lexedwards/daedalus/issues/106)) ([686d547](https://github.com/lexedwards/daedalus/commit/686d5479de400542977929dc813d0788305e08e0)), closes [#98](https://github.com/lexedwards/daedalus/issues/98)
* **skills:** suggest a retrospective at closure and run it separately ([#108](https://github.com/lexedwards/daedalus/issues/108)) ([66d5a61](https://github.com/lexedwards/daedalus/commit/66d5a61efec7c069dd2b284dd18343b82d1447dc)), closes [#99](https://github.com/lexedwards/daedalus/issues/99)

## [0.8.0](https://github.com/lexedwards/daedalus/compare/v0.7.0...v0.8.0) (2026-11-29)


### Features

* **skills:** add a principle for keeping decisions current ([#94](https://github.com/lexedwards/daedalus/issues/94)) ([348298f](https://github.com/lexedwards/daedalus/commit/348298fcc83b462ab5a5fab46f930196d8200018)), closes [#89](https://github.com/lexedwards/daedalus/issues/89)
* **skills:** rank open questions by the rework a wrong answer forces ([#90](https://github.com/lexedwards/daedalus/issues/90)) ([e3a4eed](https://github.com/lexedwards/daedalus/commit/e3a4eedb81abe510f49d5df5a418dc6269b3603b)), closes [#86](https://github.com/lexedwards/daedalus/issues/86)
* **skills:** recheck task premises before following them ([#93](https://github.com/lexedwards/daedalus/issues/93)) ([c8ab099](https://github.com/lexedwards/daedalus/commit/c8ab0996ef3acee163476f1970aec31ec1feef57)), closes [#88](https://github.com/lexedwards/daedalus/issues/88)
* **skills:** separate feasibility from fit in adoption evidence ([#92](https://github.com/lexedwards/daedalus/issues/92)) ([a207a06](https://github.com/lexedwards/daedalus/commit/a207a067a44d29fccbf2f906ab650802622abc6e)), closes [#87](https://github.com/lexedwards/daedalus/issues/87)
* **skills:** walk through the operation before slicing a plan ([#91](https://github.com/lexedwards/daedalus/issues/91)) ([a3ce2de](https://github.com/lexedwards/daedalus/commit/a3ce2de52cf78a6f391e9f1dc6a98a1017cef28b)), closes [#85](https://github.com/lexedwards/daedalus/issues/85)

## [0.7.0](https://github.com/lexedwards/daedalus/compare/v0.6.1...v0.7.0) (2026-11-27)


### Features

* **plugin:** discover skills and agents from their directories ([#52](https://github.com/lexedwards/daedalus/issues/52)) ([83e426f](https://github.com/lexedwards/daedalus/commit/83e426f9c624e6402771076025e414cad08a088a)), closes [#43](https://github.com/lexedwards/daedalus/issues/43)
* **skills:** add a principle for acting only on explicit authority ([#83](https://github.com/lexedwards/daedalus/issues/83)) ([a2d3e73](https://github.com/lexedwards/daedalus/commit/a2d3e731aed633ceeeef3c215d1f982bd960cd74)), closes [#66](https://github.com/lexedwards/daedalus/issues/66)
* **skills:** add a principle for treating content as data ([#79](https://github.com/lexedwards/daedalus/issues/79)) ([c2dcceb](https://github.com/lexedwards/daedalus/commit/c2dccebf9f06b36bd079cd967eb586f2d63d8b0f)), closes [#67](https://github.com/lexedwards/daedalus/issues/67)
* **skills:** add create-agent to own agent authoring ([#55](https://github.com/lexedwards/daedalus/issues/55)) ([8fa01eb](https://github.com/lexedwards/daedalus/commit/8fa01eb37231d1c38f62783ffac88d76ede7e127)), closes [#50](https://github.com/lexedwards/daedalus/issues/50)
* **skills:** add principle-prove-bugs-before-fixing ([#72](https://github.com/lexedwards/daedalus/issues/72)) ([7b95187](https://github.com/lexedwards/daedalus/commit/7b951874eac2c0710abd8a7b3fa8a5356fff6f61)), closes [#70](https://github.com/lexedwards/daedalus/issues/70)
* **skills:** apply the description rules to the remaining skills ([#74](https://github.com/lexedwards/daedalus/issues/74)) ([a6ed1f9](https://github.com/lexedwards/daedalus/commit/a6ed1f97d3ff226c32ec3f1ec3495884248ec4ba)), closes [#47](https://github.com/lexedwards/daedalus/issues/47)
* **skills:** make create-skill own skill maintenance and selection ([#49](https://github.com/lexedwards/daedalus/issues/49)) ([c5f24e1](https://github.com/lexedwards/daedalus/commit/c5f24e10fcd1b9d553b32393739fad75c2eb23a2)), closes [#42](https://github.com/lexedwards/daedalus/issues/42)
* **skills:** measure skill loads and request vocabulary from session history ([#54](https://github.com/lexedwards/daedalus/issues/54)) ([7b9d4b5](https://github.com/lexedwards/daedalus/commit/7b9d4b5fd41d9d61d54728e8071060bbce58e4a3)), closes [#44](https://github.com/lexedwards/daedalus/issues/44)
* **skills:** rewrite core workflow descriptions around trigger conditions ([#57](https://github.com/lexedwards/daedalus/issues/57)) ([0ed841a](https://github.com/lexedwards/daedalus/commit/0ed841a523e3a4f392ba35875f2dc449749a257a)), closes [#45](https://github.com/lexedwards/daedalus/issues/45)


### Bug Fixes

* make shipped skills and agents portable across harnesses ([#61](https://github.com/lexedwards/daedalus/issues/61)) ([47cec5b](https://github.com/lexedwards/daedalus/commit/47cec5bf0e3baf966bd1bd674a7847465f8d668c)), closes [#58](https://github.com/lexedwards/daedalus/issues/58)
* **skills:** make Claude load code-crafting and technical-writing on matching requests ([#60](https://github.com/lexedwards/daedalus/issues/60)) ([bbc1d9c](https://github.com/lexedwards/daedalus/commit/bbc1d9c94aec6e8df12bcdfbc8c2ea0b721e6322)), closes [#45](https://github.com/lexedwards/daedalus/issues/45)
* **skills:** use the AI label in the jira-epic label rule ([#82](https://github.com/lexedwards/daedalus/issues/82)) ([cbfa99b](https://github.com/lexedwards/daedalus/commit/cbfa99b3e09ea5e1fc7959a50fc6a080906751cf)), closes [#81](https://github.com/lexedwards/daedalus/issues/81)


### Documentation

* require shipped skills and agents to be portable ([#59](https://github.com/lexedwards/daedalus/issues/59)) ([a44442d](https://github.com/lexedwards/daedalus/commit/a44442d8ed7e520a870b690a6d86512f6c7e5146)), closes [#58](https://github.com/lexedwards/daedalus/issues/58)


### Refactoring

* **agents:** point the orchestrator at subagent contracts ([#77](https://github.com/lexedwards/daedalus/issues/77)) ([b90ed60](https://github.com/lexedwards/daedalus/commit/b90ed60c34d1daebac4c61aeb8c1ef0a5c6647fa)), closes [#65](https://github.com/lexedwards/daedalus/issues/65)
* **skills:** deduplicate tracker references ([#80](https://github.com/lexedwards/daedalus/issues/80)) ([9d19840](https://github.com/lexedwards/daedalus/commit/9d19840554926043989628ab463c1435f740ce64)), closes [#69](https://github.com/lexedwards/daedalus/issues/69)
* **skills:** give each duplicated rule one owner ([#71](https://github.com/lexedwards/daedalus/issues/71)) ([368ff54](https://github.com/lexedwards/daedalus/commit/368ff54282c4b1a72d95c7c8dc256fb1313d54fa)), closes [#46](https://github.com/lexedwards/daedalus/issues/46)
* **skills:** give the dependent-increment rule one owner ([#78](https://github.com/lexedwards/daedalus/issues/78)) ([27428b5](https://github.com/lexedwards/daedalus/commit/27428b598c7c10a8d592cee3fbe0c6c7e1416b9a)), closes [#64](https://github.com/lexedwards/daedalus/issues/64)
* **skills:** give worker-report evidence one owner ([#75](https://github.com/lexedwards/daedalus/issues/75)) ([44edd0b](https://github.com/lexedwards/daedalus/commit/44edd0bec1e915eec9771f6e11716052c209e73e)), closes [#63](https://github.com/lexedwards/daedalus/issues/63)
* **skills:** make decision-capture apply preserve-decision-context ([#76](https://github.com/lexedwards/daedalus/issues/76)) ([c9b891c](https://github.com/lexedwards/daedalus/commit/c9b891c0ee6abf99fc6afe02f42be11fe274e4aa)), closes [#62](https://github.com/lexedwards/daedalus/issues/62)
* **skills:** make evidence-before-verdicts own the finding standard ([#73](https://github.com/lexedwards/daedalus/issues/73)) ([66b0354](https://github.com/lexedwards/daedalus/commit/66b0354a02b7076811074c8853b900f8240a7231)), closes [#51](https://github.com/lexedwards/daedalus/issues/51)
* **skills:** trim automate-mechanics paraphrases ([#84](https://github.com/lexedwards/daedalus/issues/84)) ([e961fcc](https://github.com/lexedwards/daedalus/commit/e961fccce15675fc8d9ccec2fd58fffa1560f1b1)), closes [#68](https://github.com/lexedwards/daedalus/issues/68)


### Maintenance

* **skills:** remove the session history script ([#56](https://github.com/lexedwards/daedalus/issues/56)) ([c55e069](https://github.com/lexedwards/daedalus/commit/c55e0696fd62151fb935ec196fc3a97ef207cd43))

## [0.6.1](https://github.com/lexedwards/daedalus/compare/v0.6.0...v0.6.1) (2026-11-27)


### Bug Fixes

* **skills:** compose SDLC workflows at task transitions ([#40](https://github.com/lexedwards/daedalus/issues/40)) ([4bba43b](https://github.com/lexedwards/daedalus/commit/4bba43b13a4e1af282802befd7fba025f6d509b9))

## [0.6.0](https://github.com/lexedwards/daedalus/compare/v0.5.1...v0.6.0) (2026-11-05)


### Features

* **agents:** support isolated adversarial mutation experiments ([#37](https://github.com/lexedwards/daedalus/issues/37)) ([4d9de05](https://github.com/lexedwards/daedalus/commit/4d9de0594b39a16f1ad851bc0d0f6ef5336e5019)), closes [#36](https://github.com/lexedwards/daedalus/issues/36)

## [0.5.1](https://github.com/lexedwards/daedalus/compare/v0.5.0...v0.5.1) (2026-11-04)


### Bug Fixes

* **pr-delivery:** make PR descriptions reviewer summaries ([#34](https://github.com/lexedwards/daedalus/issues/34)) ([2037156](https://github.com/lexedwards/daedalus/commit/2037156ee71dfef665e340d6b0f72a8e059472fe)), closes [#33](https://github.com/lexedwards/daedalus/issues/33)

## [0.5.0](https://github.com/lexedwards/daedalus/compare/v0.4.0...v0.5.0) (2026-10-29)


### Features

* **plugins:** add Copilot marketplace and Claude and Cursor manifests ([#31](https://github.com/lexedwards/daedalus/issues/31)) ([0f25e0b](https://github.com/lexedwards/daedalus/commit/0f25e0b74e03ad4c2e970709a247d043cb51d96c))

## [0.4.0](https://github.com/lexedwards/daedalus/compare/v0.3.0...v0.4.0) (2026-10-24)


### Features

* **skills:** align workflow standards through focused principles ([#30](https://github.com/lexedwards/daedalus/issues/30)) ([f6696ba](https://github.com/lexedwards/daedalus/commit/f6696ba8fc8c8f9722e57bbe02187a03e06281f6))
* **skills:** define investigation completion gates ([#23](https://github.com/lexedwards/daedalus/issues/23)) ([dcb8801](https://github.com/lexedwards/daedalus/commit/dcb88013cba9e3aa4344eafe8e07b23b36a41db3))
* **skills:** validate build-versus-adopt assumptions ([#24](https://github.com/lexedwards/daedalus/issues/24)) ([49da2fc](https://github.com/lexedwards/daedalus/commit/49da2fc55a9ea05f92478de82b2956679210ff2c))
* **skills:** verify stateful workflow handoffs ([#22](https://github.com/lexedwards/daedalus/issues/22)) ([bbc5c7e](https://github.com/lexedwards/daedalus/commit/bbc5c7eaca013932758c072f3c2f456425b36e66))

## [0.3.0](https://github.com/lexedwards/daedalus/compare/v0.2.0...v0.3.0) (2026-10-22)


### Features

* **ci:** automate checks and release pull requests ([#13](https://github.com/lexedwards/daedalus/issues/13)) ([ea49d6e](https://github.com/lexedwards/daedalus/commit/ea49d6ea50a2b503fb7420533234e889822737df))
* **skills:** add approval-gated session retrospectives ([#17](https://github.com/lexedwards/daedalus/issues/17)) ([e392f38](https://github.com/lexedwards/daedalus/commit/e392f384413e6887b540891a4ef7593d85e74497))
* **skills:** automate repeatable mechanics across workflows ([#15](https://github.com/lexedwards/daedalus/issues/15)) ([15c9f97](https://github.com/lexedwards/daedalus/commit/15c9f97eef9658450cd8b2ef1df74c391db2126a))


### Bug Fixes

* **lint:** exclude the generated root changelog ([#18](https://github.com/lexedwards/daedalus/issues/18)) ([68115a4](https://github.com/lexedwards/daedalus/commit/68115a40fced198ee68e82b2a38bf818f1939d30))
